import { createRequire } from "node:module";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { DEFAULT_DAILY_STACK, SUPPLEMENT_STACK, type StackSlug } from "../apps/web/lib/nutrition.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_FILES = ["packages/db/.env", "apps/web/.env.local", "apps/web/.env", ".env"];

export const BATCH_RECIPE_NAME = "Batch prep";
export const DEFAULT_TRAINING_SPLIT = ["Push", "Pull", "Legs", "Push", "Pull", "Legs", "Rest"] as const;

export interface MacroTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface CatalogFood {
  id: number;
  name: string;
  servingUnit: string;
}

export interface ProfileSetup {
  email: string;
  macros: MacroTargets;
  stack: StackSlug[];
  foods: CatalogFood[];
  split: string[];
}

export function parseEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid email.");
  }
  return email;
}

export function parseMacros(input: {
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}): MacroTargets {
  return {
    calories: macroNumber("Calories", input.calories, 800, 8000),
    protein: macroNumber("Protein", input.protein, 0, 500),
    carbs: macroNumber("Carbs", input.carbs, 0, 1000),
    fat: macroNumber("Fat", input.fat, 0, 400),
  };
}

export function parseStack(raw: string): StackSlug[] {
  const text = raw.trim();
  if (!text) return [...DEFAULT_DAILY_STACK];
  const slugs: StackSlug[] = [];
  for (const part of text.split(",")) {
    const token = part.trim().toLowerCase();
    if (!token) continue;
    const match = SUPPLEMENT_STACK.find(
      (item) => item.slug === token || item.name.toLowerCase() === token,
    );
    if (!match) {
      throw new Error(`Unknown supplement "${part.trim()}". Use one of: ${SUPPLEMENT_STACK.map((item) => item.name).join(", ")}.`);
    }
    if (!slugs.includes(match.slug)) slugs.push(match.slug);
  }
  if (slugs.length === 0) throw new Error("Choose at least one supplement, or press Enter for the default stack.");
  return slugs;
}

export function parseSplit(raw: string): string[] {
  const text = raw.trim();
  if (!text) return [...DEFAULT_TRAINING_SPLIT];
  const days = text.split(",").map((day) => day.trim()).filter((day) => day.length > 0);
  if (days.length !== 7) throw new Error("Enter seven training days, Monday through Sunday, separated by commas.");
  if (days.some((day) => day.length > 24)) throw new Error("Each training day must be 24 characters or fewer.");
  return days;
}

export function matchFood(query: string, foods: readonly CatalogFood[]): CatalogFood {
  const needle = query.trim().toLowerCase();
  if (!needle) throw new Error("Enter an ingredient name.");
  const exact = foods.filter((food) => food.name.toLowerCase() === needle);
  if (exact.length === 1) return exact[0]!;
  if (exact.length > 1) {
    throw new Error(`"${query.trim()}" matches more than one catalog food. Use the full name.`);
  }
  if (foods.length === 1) return foods[0]!;
  if (foods.length === 0) throw new Error(`No catalog food matches "${query.trim()}".`);
  const names = foods.map((food) => food.name).join(", ");
  throw new Error(`"${query.trim()}" matches ${foods.length} foods: ${names}. Use the full name.`);
}

export function ingredientUnit(servingUnit: string): "g" | "ml" {
  const unit = servingUnit.trim().toLowerCase();
  if (unit === "ml" || unit === "milliliter" || unit === "milliliters") return "ml";
  return "g";
}

export function nextPreferences(
  existing: unknown,
  macros: MacroTargets,
  split: readonly string[],
  favoriteNames: readonly string[],
): Record<string, unknown> {
  const preferences = preferenceObject(existing);
  const onboarding = preferenceObject(preferences.onboarding);
  preferences.onboarding = {
    ...onboarding,
    targetCalories: macros.calories,
    protein: macros.protein,
    carbs: macros.carbs,
    fat: macros.fat,
  };
  preferences.trainingSplit = { days: [...split] };
  preferences.batchPrepFavorites = [...favoriteNames];
  return preferences;
}

export function recipeIngredients(foods: readonly CatalogFood[]) {
  return foods.map((food) => ({
    food_id: food.id,
    name: food.name,
    amount: 100,
    unit: ingredientUnit(food.servingUnit),
  }));
}

export function isLiveSupabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1") return false;
    return true;
  } catch {
    return false;
  }
}

function macroNumber(label: string, raw: string, min: number, max: number): number {
  const value = Number(raw.trim());
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
  }
  return value;
}

function preferenceObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}

interface ProfileWriter {
  findUserId(email: string): Promise<string | null>;
  readPreferences(userId: string): Promise<unknown>;
  writePreferences(userId: string, preferences: Record<string, unknown>): Promise<void>;
  supplementsBySlug(slugs: readonly string[]): Promise<{ id: number; slug: string }[]>;
  replaceDefaultStack(userId: string, supplementIds: readonly number[]): Promise<void>;
  ensureTodayStack(userId: string, supplementIds: readonly number[], day: string): Promise<void>;
  searchFoods(query: string): Promise<CatalogFood[]>;
  saveBatchRecipe(userId: string, foods: readonly CatalogFood[]): Promise<void>;
}

export async function applyProfileSetup(writer: ProfileWriter, setup: ProfileSetup, day: string): Promise<void> {
  const userId = await writer.findUserId(setup.email);
  if (!userId) {
    throw new Error(`No Iron Macro account uses ${setup.email}. Sign up once, then run this again.`);
  }
  const catalog = await writer.supplementsBySlug(setup.stack);
  const missing = setup.stack.filter((slug) => !catalog.some((row) => row.slug === slug));
  if (missing.length > 0) {
    throw new Error(`${missing[0]} is not in the supplement catalog yet.`);
  }
  const existing = await writer.readPreferences(userId);
  await writer.writePreferences(
    userId,
    nextPreferences(existing, setup.macros, setup.split, setup.foods.map((food) => food.name)),
  );
  const ids = setup.stack.map((slug) => catalog.find((row) => row.slug === slug)!.id);
  await writer.replaceDefaultStack(userId, ids);
  await writer.ensureTodayStack(userId, ids, day);
  await writer.saveBatchRecipe(userId, setup.foods);
}

function loadEnvFiles(): void {
  for (const relative of ENV_FILES) {
    const absolute = path.join(ROOT, relative);
    if (!existsSync(absolute)) continue;
    for (const line of readFileSync(absolute, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const separator = trimmed.indexOf("=");
      if (separator === -1) continue;
      const key = trimmed.slice(0, separator).trim();
      let value = trimmed.slice(separator + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}

function liveClient(): ServiceClient {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in packages/db/.env.");
  }
  if (!isLiveSupabaseUrl(url)) {
    throw new Error("SUPABASE_URL must be the live https project, not a local Supabase.");
  }
  if (serviceRoleKey.startsWith("sb_publishable_")) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is a publishable key. Use the service role key.");
  }
  const require = createRequire(path.join(ROOT, "packages/db/package.json"));
  const { createClient } = require("@supabase/supabase-js") as {
    createClient: (url: string, key: string, options: { auth: { persistSession: boolean; autoRefreshToken: boolean } }) => ServiceClient;
  };
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

interface ServiceClient {
  auth: {
    admin: {
      listUsers(args: { page: number; perPage: number }): Promise<{
        data: { users: { id: string; email?: string | null }[] };
        error: { message: string } | null;
      }>;
    };
  };
  from(table: string): ServiceQuery;
}

interface ServiceQuery {
  select(columns: string): ServiceQuery;
  eq(column: string, value: unknown): ServiceQuery;
  in(column: string, values: readonly unknown[]): ServiceQuery;
  ilike(column: string, pattern: string): ServiceQuery;
  limit(count: number): Promise<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>;
  maybeSingle(): Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
  update(values: Record<string, unknown>): ServiceQuery;
  delete(): ServiceQuery;
  not(column: string, operator: string, value: string): Promise<{ error: { message: string } | null }>;
  upsert(values: unknown, options: Record<string, unknown>): Promise<{ error: { message: string } | null }>;
  insert(values: unknown): Promise<{ error: { message: string } | null }>;
}

function supabaseWriter(db: ServiceClient): ProfileWriter {
  return {
    async findUserId(email) {
      for (let page = 1; page < 50; page += 1) {
        const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
        if (error) throw new Error(error.message);
        const match = data.users.find((user) => user.email?.toLowerCase() === email);
        if (match) return match.id;
        if (data.users.length < 200) return null;
      }
      return null;
    },
    async readPreferences(userId) {
      const { data, error } = await db.from("profiles").select("preferences").eq("id", userId).maybeSingle();
      if (error) throw new Error(error.message);
      return data?.preferences ?? {};
    },
    async writePreferences(userId, preferences) {
      const { data, error } = await db
        .from("profiles")
        .update({ preferences })
        .eq("id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error("That account has no profile row yet.");
    },
    async supplementsBySlug(slugs) {
      const { data, error } = await db.from("master_supplements").select("id, slug").in("slug", [...slugs]);
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({ id: Number(row.id), slug: String(row.slug) }));
    },
    async replaceDefaultStack(userId, supplementIds) {
      const removal = db.from("user_default_supplements").delete().eq("profile_id", userId);
      const { error: deleteError } = await (supplementIds.length > 0
        ? removal.not("supplement_id", "in", `(${supplementIds.join(",")})`)
        : removal);
      if (deleteError) throw new Error(deleteError.message);
      if (supplementIds.length === 0) return;
      const { error } = await db.from("user_default_supplements").upsert(
        supplementIds.map((supplementId) => ({ profile_id: userId, supplement_id: supplementId })),
        { onConflict: "profile_id,supplement_id" },
      );
      if (error) throw new Error(error.message);
      const { error: settingsError } = await db
        .from("user_stack_settings")
        .upsert({ profile_id: userId }, { onConflict: "profile_id" });
      if (settingsError) throw new Error(settingsError.message);
    },
    async ensureTodayStack(userId, supplementIds, day) {
      if (supplementIds.length === 0) return;
      const { error } = await db.from("daily_supplements").upsert(
        supplementIds.map((supplementId) => ({
          profile_id: userId,
          supplement_id: supplementId,
          taken_on: day,
          servings: 1,
          taken: false,
        })),
        { onConflict: "profile_id,supplement_id,taken_on", ignoreDuplicates: true },
      );
      if (error) throw new Error(error.message);
    },
    async searchFoods(query) {
      const { data, error } = await db
        .from("master_foods")
        .select("id, name, serving_unit")
        .ilike("name", `%${query.replaceAll("%", "").replaceAll("_", "")}%`)
        .limit(8);
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        id: Number(row.id),
        name: String(row.name),
        servingUnit: String(row.serving_unit),
      }));
    },
    async saveBatchRecipe(userId, foods) {
      const ingredients = recipeIngredients(foods);
      const { data: existing, error: readError } = await db
        .from("user_recipes")
        .select("id")
        .eq("profile_id", userId)
        .eq("name", BATCH_RECIPE_NAME)
        .maybeSingle();
      if (readError) throw new Error(readError.message);
      if (existing?.id != null) {
        const { error } = await db
          .from("user_recipes")
          .update({ portions: 1, ingredients })
          .eq("id", existing.id)
          .eq("profile_id", userId);
        if (error) throw new Error(error.message);
        return;
      }
      const { error } = await db.from("user_recipes").insert({
        profile_id: userId,
        name: BATCH_RECIPE_NAME,
        portions: 1,
        ingredients,
        calories_kcal: 0,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
        fiber_g: 0,
      });
      if (error) throw new Error(error.message);
    },
  };
}

async function promptSetup(writer: ProfileWriter): Promise<ProfileSetup | null> {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const email = parseEmail(await rl.question("Email: "));
    const macros = parseMacros({
      calories: await rl.question("Target calories: "),
      protein: await rl.question("Protein grams: "),
      carbs: await rl.question("Carb grams: "),
      fat: await rl.question("Fat grams: "),
    });
    stdout.write(`Supplements: ${SUPPLEMENT_STACK.map((item) => item.name).join(", ")}\n`);
    const stack = parseStack(await rl.question("Daily stack (Enter for the default): "));
    const ingredientText = (await rl.question("Favorite batch-prep ingredients, comma-separated: ")).trim();
    if (!ingredientText) throw new Error("Enter at least one batch-prep ingredient.");
    const queries = ingredientText.split(",").map((part) => part.trim()).filter((part) => part.length > 0);
    if (queries.length < 1 || queries.length > 30) {
      throw new Error("Enter between 1 and 30 ingredients.");
    }
    const foods: CatalogFood[] = [];
    for (const query of queries) {
      foods.push(matchFood(query, await writer.searchFoods(query)));
    }
    const split = parseSplit(
      await rl.question("Training split, Monday through Sunday (Enter for Push / Pull / Legs): "),
    );
    stdout.write("\n");
    stdout.write(`${email}\n`);
    stdout.write(`${macros.calories} kcal · ${macros.protein} g protein · ${macros.carbs} g carbs · ${macros.fat} g fat\n`);
    stdout.write(`Stack: ${stack.join(", ")}\n`);
    stdout.write(`Batch prep: ${foods.map((food) => food.name).join(", ")}\n`);
    stdout.write(`Split: ${split.join(", ")}\n`);
    const confirm = (await rl.question("\nWrite this to the live profile? Type yes: ")).trim().toLowerCase();
    if (confirm !== "yes") return null;
    return { email, macros, stack, foods, split };
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  loadEnvFiles();
  const writer = supabaseWriter(liveClient());
  const today = new Date();
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const setup = await promptSetup(writer);
  if (!setup) {
    stdout.write("Cancelled. Nothing was written.\n");
    return;
  }
  await applyProfileSetup(writer, setup, day);
  stdout.write(`\n${setup.email} is ready in Iron Macro.\n`);
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
