import { isSupabaseConfigured, practiceActorId } from "@ironmacro/db";

import { uncheckedDefaultIds } from "@/lib/daily-stack";
import { foodSearchText, MASTER_SEARCH_LIMIT } from "@/lib/master-search";
import { rememberFoods, searchCachedFoods } from "@/lib/offline/food-cache";
import { enqueueMutation } from "@/lib/offline/queue";
import { isRetryableOffline } from "@/lib/offline/mutations";
import { browserOnline } from "@/lib/offline/network";
import {
  readSupplementSnapshot,
  rememberSupplementDefaults,
  rememberSupplementTaken,
  writeSupplementSnapshot,
} from "@/lib/offline/supplement-snapshot";
import {
  isMealSlot,
  isStackSlug,
  localDateISO,
  scaleNutrient,
  SUPPLEMENT_STACK,
  type MealEntry,
  type MealSlot,
  type StackSlug,
} from "@/lib/nutrition";
import { createClient } from "@/lib/supabase/client";

export interface FoodChoice {
  id: number;
  name: string;
  brand: string | null;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}

export interface DaySnapshot {
  configured: boolean;
  signedIn: boolean;
  meals: MealEntry[];
  takenSlugs: string[];
  notice: string | null;
}

interface QueryError {
  message: string;
  code?: string;
  name?: string;
}

interface QueryResult<T> {
  data: T | null;
  error: QueryError | null;
}

interface Filter<T> extends PromiseLike<QueryResult<T>> {
  eq(column: string, value: string | number): Filter<T>;
  in(column: string, values: readonly (string | number)[]): Filter<T>;
  not(column: string, operator: string, value: string): Filter<T>;
  ilike(column: string, pattern: string): Filter<T>;
  textSearch(
    column: string,
    query: string,
    options: { type: "websearch"; config: "english" },
  ): Filter<T>;
  order(column: string, options: { ascending: boolean }): Filter<T>;
  limit(count: number): Filter<T>;
  single(): Promise<QueryResult<T>>;
}

interface NutritionTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "master_supplements"): {
    select(columns: string): Filter<SupplementRow[]>;
  };
  from(table: "daily_supplements"): {
    select(columns: string): Filter<DailyRow[]>;
    insert(values: Record<string, unknown>): PromiseLike<QueryResult<null>>;
    upsert(
      values: Record<string, unknown>,
      options: { onConflict: string },
    ): PromiseLike<QueryResult<null>>;
    update(values: Record<string, unknown>): Filter<null>;
    delete(): Filter<null>;
  };
  from(table: "user_default_supplements"): {
    select(columns: string): Filter<DefaultRow[]>;
    upsert(
      values: readonly Record<string, unknown>[],
      options: { onConflict: string },
    ): PromiseLike<QueryResult<null>>;
    delete(): Filter<null>;
  };
  from(table: "user_stack_settings"): {
    select(columns: string): Filter<SettingsRow[]>;
    upsert(
      values: Record<string, unknown>,
      options: { onConflict: string },
    ): PromiseLike<QueryResult<null>>;
  };
  from(table: "meal_logs"): {
    select(columns: string): Filter<MealRow[]>;
    insert(values: Record<string, unknown>): {
      select(columns: string): {
        single(): Promise<QueryResult<MealRow>>;
      };
    };
    delete(): Filter<null>;
  };
  from(table: "master_foods"): {
    select(columns: string): Filter<FoodRow[]>;
  };
}

interface SupplementRow {
  id: number;
  slug: string;
  name: string;
}

interface DailyRow {
  supplement_id: number;
  taken?: boolean | null;
}

interface DefaultRow {
  supplement_id: number;
}

interface SettingsRow {
  profile_id: string;
}

interface MealRow {
  id: number;
  meal_slot: string;
  servings: number | string;
  calories_kcal: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fat_g: number | string;
  food_id: number;
}

interface FoodRow {
  id: number;
  name: string;
  brand?: string | null;
  serving_size?: number | string;
  serving_unit?: string;
  calories_kcal?: number | string;
  protein_g?: number | string;
  carbs_g?: number | string;
  fat_g?: number | string;
  fiber_g?: number | string;
}

const STACK_SLUGS = SUPPLEMENT_STACK.map((item) => item.slug);

export async function loadDay(day: string): Promise<DaySnapshot> {
  const empty: DaySnapshot = {
    configured: false,
    signedIn: false,
    meals: [],
    takenSlugs: [],
    notice: null,
  };

  if (!configured()) return empty;

  try {
    const db = tables();
    const userId = await currentUserId(db);
    if (!userId) return { ...empty, configured: true };

    const [meals, takenSlugs] = await Promise.all([
      loadMeals(db, userId, day),
      loadTakenSlugs(db, userId, day),
    ]);
    return { configured: true, signedIn: true, meals, takenSlugs, notice: null };
  } catch (error) {
    return {
      ...empty,
      configured: true,
      notice: error instanceof Error ? error.message : "Could not load this day.",
    };
  }
}

export async function searchFoods(query: string): Promise<FoodChoice[]> {
  const text = foodSearchText(query);
  if (!text) return [];
  if (!configured()) return searchCachedFoods(query);

  try {
    const hits = await searchFoodsOnline(text);
    await rememberFoods(hits);
    return hits;
  } catch (error) {
    if (!isRetryableOffline(error, browserOnline())) throw error;
    return searchCachedFoods(query);
  }
}

async function searchFoodsOnline(text: string): Promise<FoodChoice[]> {
  const db = tables();
  const userId = await currentUserId(db);
  if (!userId) return [];

  const { data, error } = await db
    .from("master_foods")
    .select(
      "id,name,brand,serving_size,serving_unit,calories_kcal,protein_g,carbs_g,fat_g,fiber_g",
    )
    .textSearch("search_vector", text, { type: "websearch", config: "english" })
    .order("name", { ascending: true })
    .limit(MASTER_SEARCH_LIMIT);
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: Number(row.id),
    name: row.name,
    brand: row.brand ?? null,
    servingSize: asNumber(row.serving_size),
    servingUnit: row.serving_unit ?? "serving",
    calories: asNumber(row.calories_kcal),
    protein: asNumber(row.protein_g),
    carbs: asNumber(row.carbs_g),
    fat: asNumber(row.fat_g),
    fiber: asNumber(row.fiber_g),
  }));
}

export interface SupplementDay {
  configured: boolean;
  signedIn: boolean;
  taken: Record<string, boolean>;
  savedDefaults: StackSlug[];
  stackSaved: boolean;
  notice: string | null;
}

export async function loadSupplementDay(day: string): Promise<SupplementDay> {
  const empty: SupplementDay = {
    configured: false,
    signedIn: false,
    taken: {},
    savedDefaults: [],
    stackSaved: false,
    notice: null,
  };
  if (!configured()) return empty;

  if (!browserOnline()) {
    const cached = await readSupplementSnapshot(day);
    if (cached) return { ...cached, notice: null };
  }

  try {
    const snapshot = await commitSupplementDay(day);
    await writeSupplementSnapshot(day, snapshot);
    return snapshot;
  } catch (error) {
    const cached = await readSupplementSnapshot(day);
    if (cached && isRetryableOffline(error, browserOnline())) return { ...cached, notice: null };
    return {
      ...empty,
      configured: true,
      notice: error instanceof Error ? error.message : "Could not load the supplement stack.",
    };
  }
}

async function commitSupplementDay(day: string): Promise<SupplementDay> {
  const db = tables();
  const userId = await currentUserId(db);
  if (!userId) {
    return {
      configured: true,
      signedIn: false,
      taken: {},
      savedDefaults: [],
      stackSaved: false,
      notice: null,
    };
  }

  const supplements = await loadStackSupplements(db);
  const byId = new Map(supplements.map((row) => [Number(row.id), row.slug]));
  const [savedDefaults, stackSaved] = await Promise.all([
    loadSavedDefaults(db, userId, byId),
    loadStackSaved(db, userId),
  ]);

  if (day === localDateISO()) {
    await ensureUncheckedDefaults(db, userId, day, savedDefaults, supplements);
  }

  const taken = await loadTakenFlags(db, userId, day, supplements);
  return { configured: true, signedIn: true, taken, savedDefaults, stackSaved, notice: null };
}

export async function saveDefaultStack(slugs: readonly StackSlug[]): Promise<void> {
  const day = localDateISO();
  if (!browserOnline()) {
    await rememberSupplementDefaults(day, slugs);
    await enqueueMutation({ kind: "supplement-defaults", slugs: [...slugs] });
    return;
  }
  try {
    await commitDefaultStack(slugs);
  } catch (error) {
    if (!isRetryableOffline(error, browserOnline())) throw error;
    await rememberSupplementDefaults(day, slugs);
    await enqueueMutation({ kind: "supplement-defaults", slugs: [...slugs] });
    return;
  }
  await rememberSupplementDefaults(day, slugs);
}

export async function commitDefaultStack(slugs: readonly StackSlug[]): Promise<void> {
  const db = tables();
  const userId = await requiredUserId(db);
  const supplements = await loadStackSupplements(db);
  const selected = supplements.filter((row) => slugs.includes(row.slug as StackSlug));
  const missing = slugs.filter((slug) => !selected.some((row) => row.slug === slug));
  if (missing.length > 0) {
    const label = SUPPLEMENT_STACK.find((item) => item.slug === missing[0])?.name ?? missing[0];
    throw new Error(`${label} is not in the supplement catalog yet.`);
  }

  if (selected.length > 0) {
    const { error } = await db.from("user_default_supplements").upsert(
      selected.map((row) => ({ profile_id: userId, supplement_id: row.id })),
      { onConflict: "profile_id,supplement_id" },
    );
    if (error) throw new Error(error.message);
  }

  const keep = selected.map((row) => Number(row.id));
  const removal = db.from("user_default_supplements").delete().eq("profile_id", userId);
  const { error: deleteError } = await (keep.length > 0
    ? removal.not("supplement_id", "in", `(${keep.join(",")})`)
    : removal);
  if (deleteError) throw new Error(deleteError.message);

  const { error: settingsError } = await db
    .from("user_stack_settings")
    .upsert({ profile_id: userId }, { onConflict: "profile_id" });
  if (settingsError) throw new Error(settingsError.message);

  await ensureUncheckedDefaults(db, userId, localDateISO(), slugs, supplements);
}

export async function setSupplementTaken(slug: string, day: string, taken: boolean): Promise<void> {
  if (!browserOnline()) {
    await rememberSupplementTaken(day, slug, taken);
    await enqueueMutation({ kind: "supplement-taken", slug, day, taken });
    return;
  }
  try {
    await commitSupplementTaken(slug, day, taken);
  } catch (error) {
    if (!isRetryableOffline(error, browserOnline())) throw error;
    await rememberSupplementTaken(day, slug, taken);
    await enqueueMutation({ kind: "supplement-taken", slug, day, taken });
    return;
  }
  await rememberSupplementTaken(day, slug, taken);
}

export async function commitSupplementTaken(slug: string, day: string, taken: boolean): Promise<void> {
  const item = SUPPLEMENT_STACK.find((entry) => entry.slug === slug);
  const label = item?.name ?? slug;
  const db = tables();
  const userId = await requiredUserId(db);
  const supplement = await findSupplement(db, slug, label);
  const { error } = await db.from("daily_supplements").upsert(
    {
      profile_id: userId,
      supplement_id: supplement.id,
      taken_on: day,
      servings: 1,
      taken,
    },
    { onConflict: "profile_id,supplement_id,taken_on" },
  );
  if (error) throw new Error(error.message);
}

export async function addMealLog(input: {
  day: string;
  mealSlot: MealSlot;
  food: FoodChoice;
  servings: number;
}): Promise<MealEntry> {
  const db = tables();
  const userId = await requiredUserId(db);
  const { data, error } = await db
    .from("meal_logs")
    .insert({
      profile_id: userId,
      food_id: input.food.id,
      eaten_on: input.day,
      meal_slot: input.mealSlot,
      servings: input.servings,
    })
    .select("id,meal_slot,servings,calories_kcal,protein_g,carbs_g,fat_g,food_id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not log that meal.");

  return toMealEntry(data, input.food.name);
}

export async function removeMealLog(id: number): Promise<void> {
  const db = tables();
  const userId = await requiredUserId(db);
  const { error } = await db.from("meal_logs").delete().eq("id", id).eq("profile_id", userId);
  if (error) throw new Error(error.message);
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

function tables(): NutritionTables {
  if (!configured()) {
    throw new Error("Add the Supabase URL and publishable key before saving this day.");
  }
  return createClient() as unknown as NutritionTables;
}

async function currentUserId(db: NutritionTables): Promise<string | null> {
  const { data, error } = await db.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") throw new Error(error.message);
  return practiceActorId(data.user?.id ?? null);
}

async function requiredUserId(db: NutritionTables): Promise<string> {
  const userId = await currentUserId(db);
  if (!userId) throw new Error("Sign in to save this day.");
  return userId;
}

async function findSupplement(
  db: NutritionTables,
  slug: string,
  label: string,
): Promise<SupplementRow> {
  const { data, error } = await db
    .from("master_supplements")
    .select("id,slug,name")
    .eq("slug", slug)
    .limit(1);
  if (error) throw new Error(error.message);
  const supplement = data?.[0];
  if (!supplement) {
    throw new Error(`${label} is not in the supplement catalog yet.`);
  }
  return supplement;
}

async function loadStackSupplements(db: NutritionTables): Promise<SupplementRow[]> {
  const { data, error } = await db.from("master_supplements").select("id,slug,name").in("slug", STACK_SLUGS);
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function loadSavedDefaults(
  db: NutritionTables,
  userId: string,
  byId: ReadonlyMap<number, string>,
): Promise<StackSlug[]> {
  const { data, error } = await db
    .from("user_default_supplements")
    .select("supplement_id")
    .eq("profile_id", userId);
  if (error) throw new Error(error.message);
  return (data ?? []).flatMap((row) => {
    const slug = byId.get(Number(row.supplement_id));
    return slug && isStackSlug(slug) ? [slug] : [];
  });
}

async function loadStackSaved(db: NutritionTables, userId: string): Promise<boolean> {
  const { data, error } = await db
    .from("user_stack_settings")
    .select("profile_id")
    .eq("profile_id", userId)
    .limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

async function ensureUncheckedDefaults(
  db: NutritionTables,
  userId: string,
  day: string,
  slugs: readonly StackSlug[],
  supplements: readonly SupplementRow[],
): Promise<void> {
  const wanted = supplements.filter((row) => isStackSlug(row.slug) && slugs.includes(row.slug));
  if (wanted.length === 0) return;

  const ids = wanted.map((row) => Number(row.id));
  const { data, error } = await db
    .from("daily_supplements")
    .select("supplement_id,taken")
    .eq("profile_id", userId)
    .eq("taken_on", day)
    .in("supplement_id", ids);
  if (error) throw new Error(error.message);

  const missing = uncheckedDefaultIds(ids, (data ?? []).map((row) => Number(row.supplement_id)));
  for (const supplementId of missing) {
    const { error: insertError } = await db.from("daily_supplements").insert({
      profile_id: userId,
      supplement_id: supplementId,
      taken_on: day,
      servings: 1,
      taken: false,
    });
    if (insertError && insertError.code !== "23505") throw new Error(insertError.message);
  }
}

async function loadTakenFlags(
  db: NutritionTables,
  userId: string,
  day: string,
  supplements: readonly SupplementRow[],
): Promise<Record<string, boolean>> {
  const flags: Record<string, boolean> = {};
  for (const item of SUPPLEMENT_STACK) flags[item.slug] = false;
  if (supplements.length === 0) return flags;

  const byId = new Map(supplements.map((row) => [Number(row.id), row.slug]));
  const { data, error } = await db
    .from("daily_supplements")
    .select("supplement_id,taken")
    .eq("profile_id", userId)
    .eq("taken_on", day)
    .in("supplement_id", [...byId.keys()]);
  if (error) throw new Error(error.message);

  for (const row of data ?? []) {
    const slug = byId.get(Number(row.supplement_id));
    if (slug && isStackSlug(slug)) flags[slug] = row.taken !== false;
  }
  return flags;
}

async function loadTakenSlugs(
  db: NutritionTables,
  userId: string,
  day: string,
): Promise<string[]> {
  const { data: supplements, error: supplementError } = await db
    .from("master_supplements")
    .select("id,slug,name")
    .in("slug", STACK_SLUGS);
  if (supplementError) throw new Error(supplementError.message);

  const byId = new Map((supplements ?? []).map((row) => [Number(row.id), row.slug]));
  const ids = [...byId.keys()];
  if (ids.length === 0) return [];

  const { data: taken, error } = await db
    .from("daily_supplements")
    .select("supplement_id,taken")
    .eq("profile_id", userId)
    .eq("taken_on", day)
    .in("supplement_id", ids);
  if (error) throw new Error(error.message);

  return (taken ?? [])
    .filter((row) => row.taken !== false)
    .map((row) => byId.get(Number(row.supplement_id)))
    .filter((slug): slug is string => Boolean(slug));
}

async function loadMeals(db: NutritionTables, userId: string, day: string): Promise<MealEntry[]> {
  const { data, error } = await db
    .from("meal_logs")
    .select("id,meal_slot,servings,calories_kcal,protein_g,carbs_g,fat_g,food_id")
    .eq("profile_id", userId)
    .eq("eaten_on", day);
  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const foodIds = [...new Set(rows.map((row) => Number(row.food_id)))];
  const names = new Map<number, string>();
  if (foodIds.length > 0) {
    const { data: foods, error: foodError } = await db
      .from("master_foods")
      .select("id,name")
      .in("id", foodIds);
    if (foodError) throw new Error(foodError.message);
    for (const food of foods ?? []) names.set(Number(food.id), food.name);
  }

  return rows
    .map((row) => toMealEntry(row, names.get(Number(row.food_id)) ?? "Food"))
    .filter((meal) => isMealSlot(meal.mealSlot));
}

function toMealEntry(row: MealRow, name: string): MealEntry {
  const servings = asNumber(row.servings);
  return {
    id: Number(row.id),
    mealSlot: isMealSlot(row.meal_slot) ? row.meal_slot : "snack",
    name,
    servings,
    calories: asNumber(row.calories_kcal) || scaleNutrient(0, servings),
    protein: asNumber(row.protein_g),
    carbs: asNumber(row.carbs_g),
    fat: asNumber(row.fat_g),
  };
}

function asNumber(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}
