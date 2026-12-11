/**
 * Deterministic starter training and meal-prep rows.
 *
 * Catalog primary keys are bigint identity values. importStarterTemplates
 * resolves them by exact name (case-insensitive) and writes the numeric id.
 * The profile id passed as userId is the uuid.
 *
 * Nutrient totals for the oats recipe use the same per-100 g / per-100 ml
 * USDA figures as the starter food catalog, rounded per ingredient to 2
 * decimals the way private.snapshot_recipe_nutrients does. A live insert
 * still lets that trigger recompute from the matched master_foods row.
 */

import type { IronMacroClient } from "./src/client.ts";
import type { Json } from "./src/database.types.ts";

export const HYPERTROPHY_PPL_SLUG = "hypertrophy-ppl";
export const HYPERTROPHY_PPL_NAME = "Hypertrophy Push/Pull/Legs";
export const OVERNIGHT_OATS_NAME = "5-Jar Overnight Oats Base";
export const OVERNIGHT_OATS_JARS = 5;
export const HYPERTROPHY_RPE = 8;

export interface StarterExercise {
  name: string;
  /**
   * Exact master_exercises.name values. The requested name is first.
   * Later entries are the starter-catalog spelling of the same movement.
   */
  catalogNames: readonly string[];
  sets: 3 | 4;
  repMin: number;
  repMax: number;
  rpe: typeof HYPERTROPHY_RPE;
}

export interface StarterDay {
  key: "push" | "pull" | "legs";
  name: "Push" | "Pull" | "Legs";
  exercises: readonly StarterExercise[];
}

export interface StarterIngredient {
  name: string;
  catalogNames: readonly string[];
  /** Amount for one jar. */
  amount: number;
  unit: "g" | "ml";
}

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

const compound = (
  name: string,
  catalogNames: readonly string[],
): StarterExercise => ({
  name,
  catalogNames,
  sets: 4,
  repMin: 8,
  repMax: 12,
  rpe: HYPERTROPHY_RPE,
});

const isolation = (
  name: string,
  catalogNames: readonly string[],
): StarterExercise => ({
  name,
  catalogNames,
  sets: 3,
  repMin: 12,
  repMax: 15,
  rpe: HYPERTROPHY_RPE,
});

/** 3-day rotating hypertrophy split. Compounds are 4×8–12, isolations 3×12–15, all RPE 8. */
export const HYPERTROPHY_PPL_DAYS: readonly StarterDay[] = [
  {
    key: "push",
    name: "Push",
    exercises: [
      compound("Incline Dumbbell Press", [
        "Incline Dumbbell Press",
        "Incline Dumbbell Bench Press (DB)",
      ]),
      compound("Dumbbell Overhead Press", [
        "Dumbbell Overhead Press",
        "Dumbbell Shoulder Press (DB)",
      ]),
      isolation("Cable Chest Fly", ["Cable Chest Fly"]),
      isolation("Barbell Front Raise", [
        "Barbell Front Raise",
        "Dumbbell Front Raise (DB)",
      ]),
      isolation("Overhead Cable Tricep Extension", [
        "Overhead Cable Tricep Extension",
        "Cable Overhead Triceps Extension",
      ]),
    ],
  },
  {
    key: "pull",
    name: "Pull",
    exercises: [
      compound("One-Arm Dumbbell Row", [
        "One-Arm Dumbbell Row",
        "One-Arm Dumbbell Row (DB)",
      ]),
      compound("Wide-Grip Lat Pulldown", [
        "Wide-Grip Lat Pulldown",
        "Cable Lat Pulldown",
      ]),
      compound("Seated Cable Row", ["Seated Cable Row", "Cable Seated Row"]),
      isolation("Face Pull", ["Face Pull", "Cable Face Pull"]),
      isolation("Incline Dumbbell Curl", [
        "Incline Dumbbell Curl",
        "Incline Dumbbell Curl (DB)",
      ]),
    ],
  },
  {
    key: "legs",
    name: "Legs",
    exercises: [
      compound("Barbell Back Squat", ["Barbell Back Squat"]),
      compound("Romanian Deadlift", [
        "Romanian Deadlift",
        "Barbell Romanian Deadlift",
      ]),
      isolation("Leg Extension", ["Leg Extension", "Machine Leg Extension"]),
      isolation("Seated Leg Curl", ["Seated Leg Curl", "Machine Leg Curl"]),
      isolation("Standing Calf Raise", [
        "Standing Calf Raise",
        "Barbell Standing Calf Raise",
      ]),
    ],
  },
];

/** One jar. The stored recipe multiplies these amounts by OVERNIGHT_OATS_JARS. */
export const OVERNIGHT_OATS_PER_JAR: readonly StarterIngredient[] = [
  { name: "Rolled Oats", catalogNames: ["Rolled Oats", "Rolled oats"], amount: 50, unit: "g" },
  { name: "Whole Milk", catalogNames: ["Whole Milk", "Whole milk"], amount: 120, unit: "ml" },
  { name: "Greek Yogurt", catalogNames: ["Greek Yogurt", "Greek yogurt"], amount: 60, unit: "g" },
  { name: "Chia Seeds", catalogNames: ["Chia Seeds", "Chia seeds"], amount: 8, unit: "g" },
  { name: "Flax Seeds", catalogNames: ["Flax Seeds", "Flax seeds"], amount: 8, unit: "g" },
  { name: "Peanut Butter", catalogNames: ["Peanut Butter", "Peanut butter"], amount: 15, unit: "g" },
  { name: "Honey", catalogNames: ["Honey"], amount: 5, unit: "g" },
];

/** USDA amounts per 100 g, or per 100 ml when the ingredient unit is ml. */
const PER_100: Record<string, MacroTotals> = {
  "Rolled Oats": { calories: 389, protein: 16.89, carbs: 66.27, fat: 6.9, fiber: 10.6 },
  "Whole Milk": { calories: 61, protein: 3.15, carbs: 4.8, fat: 3.25, fiber: 0 },
  "Greek Yogurt": { calories: 59, protein: 10.19, carbs: 3.6, fat: 0.39, fiber: 0 },
  "Chia Seeds": { calories: 486, protein: 16.54, carbs: 42.12, fat: 30.74, fiber: 34.4 },
  "Flax Seeds": { calories: 534, protein: 18.29, carbs: 28.88, fat: 42.16, fiber: 27.3 },
  "Peanut Butter": { calories: 588, protein: 25.09, carbs: 20, fat: 50, fiber: 6 },
  Honey: { calories: 304, protein: 0.3, carbs: 82.4, fat: 0, fiber: 0.2 },
};

const SERVING = 100;

function hundredths(value: number): number {
  return Math.round(value * 100);
}

/** round(per100 * amount / 100, 2), returned as hundredths. Half away from zero. */
function lineHundredths(per100: number, amount: number): number {
  const numerator = hundredths(per100) * amount;
  const quotient = Math.trunc(numerator / SERVING);
  const remainder = numerator % SERVING;
  return quotient + (remainder * 2 >= SERVING ? 1 : 0);
}

function fromHundredths(value: number): number {
  return Number((value / 100).toFixed(2));
}

export function scaleOats(jars: number): MacroTotals {
  if (!Number.isInteger(jars) || jars < 1) {
    throw new Error("Jar count must be a positive integer");
  }
  const sums = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  for (const item of OVERNIGHT_OATS_PER_JAR) {
    const basis = PER_100[item.name];
    if (!basis) throw new Error(`Missing nutrient basis for ${item.name}`);
    const amount = item.amount * jars;
    sums.calories += lineHundredths(basis.calories, amount);
    sums.protein += lineHundredths(basis.protein, amount);
    sums.carbs += lineHundredths(basis.carbs, amount);
    sums.fat += lineHundredths(basis.fat, amount);
    sums.fiber += lineHundredths(basis.fiber, amount);
  }
  return {
    calories: fromHundredths(sums.calories),
    protein: fromHundredths(sums.protein),
    carbs: fromHundredths(sums.carbs),
    fat: fromHundredths(sums.fat),
    fiber: fromHundredths(sums.fiber),
  };
}

export const OVERNIGHT_OATS_PER_JAR_TOTALS = scaleOats(1);
export const OVERNIGHT_OATS_BATCH_TOTALS = scaleOats(OVERNIGHT_OATS_JARS);

export interface StarterJarLine {
  name: string;
  /** Amount in one jar. */
  amount: number;
  unit: "g" | "ml";
  servingSize: 100;
  servingUnit: "g" | "ml";
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

/** Per-jar lines with the starter catalog’s per-100 g / per-100 ml figures. */
export function overnightOatsJarLines(): StarterJarLine[] {
  return OVERNIGHT_OATS_PER_JAR.map((item) => {
    const basis = PER_100[item.name];
    if (!basis) throw new Error(`Missing nutrient basis for ${item.name}`);
    return {
      name: item.name,
      amount: item.amount,
      unit: item.unit,
      servingSize: 100,
      servingUnit: item.unit,
      calories: basis.calories,
      protein: basis.protein,
      carbs: basis.carbs,
      fat: basis.fat,
      fiber: basis.fiber,
    };
  });
}

export interface CatalogNameRow {
  id: number;
  name: string;
}

export function matchByName<T extends CatalogNameRow>(
  rows: readonly T[],
  catalogNames: readonly string[],
): T | undefined {
  for (const name of catalogNames) {
    const wanted = name.toLowerCase();
    const hits = rows.filter((row) => row.name.toLowerCase() === wanted);
    if (hits.length === 0) continue;
    return hits.reduce((best, row) => (row.id < best.id ? row : best));
  }
  return undefined;
}

export interface ResolvedExercise {
  order: number;
  name: string;
  master_exercise_id: number;
  sets: 3 | 4;
  rep_min: number;
  rep_max: number;
  rpe: typeof HYPERTROPHY_RPE;
}

export interface ResolvedDay {
  key: StarterDay["key"];
  name: StarterDay["name"];
  exercises: ResolvedExercise[];
}

export interface RecipeIngredientInsert {
  food_id: number;
  name: string;
  amount: number;
  unit: "g" | "ml";
}

export interface OvernightOatsInsert {
  name: typeof OVERNIGHT_OATS_NAME;
  portions: typeof OVERNIGHT_OATS_JARS;
  is_starter_template: true;
  ingredients: RecipeIngredientInsert[];
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

export function resolveHypertrophyDays(rows: readonly CatalogNameRow[]): ResolvedDay[] {
  const missing: string[] = [];
  const days = HYPERTROPHY_PPL_DAYS.map((day) => ({
    key: day.key,
    name: day.name,
    exercises: day.exercises.map((exercise, index) => {
      const match = matchByName(rows, exercise.catalogNames);
      if (!match) {
        missing.push(exercise.name);
        return null;
      }
      return {
        order: index + 1,
        name: exercise.name,
        master_exercise_id: match.id,
        sets: exercise.sets,
        rep_min: exercise.repMin,
        rep_max: exercise.repMax,
        rpe: exercise.rpe,
      };
    }),
  }));
  if (missing.length > 0) {
    throw new Error(`Missing master_exercises: ${missing.join(", ")}`);
  }
  return days.map((day) => ({
    key: day.key,
    name: day.name,
    exercises: day.exercises.filter((exercise): exercise is ResolvedExercise => exercise != null),
  }));
}

export function resolveOvernightOats(rows: readonly CatalogNameRow[]): OvernightOatsInsert {
  const missing: string[] = [];
  const ingredients = OVERNIGHT_OATS_PER_JAR.map((item) => {
    const match = matchByName(rows, item.catalogNames);
    if (!match) {
      missing.push(item.name);
      return null;
    }
    return {
      food_id: match.id,
      name: item.name,
      amount: item.amount * OVERNIGHT_OATS_JARS,
      unit: item.unit,
    };
  });
  if (missing.length > 0) {
    throw new Error(`Missing master_foods: ${missing.join(", ")}`);
  }
  const totals = OVERNIGHT_OATS_BATCH_TOTALS;
  return {
    name: OVERNIGHT_OATS_NAME,
    portions: OVERNIGHT_OATS_JARS,
    is_starter_template: true,
    ingredients: ingredients.filter((item): item is RecipeIngredientInsert => item != null),
    calories_kcal: totals.calories,
    protein_g: totals.protein,
    carbs_g: totals.carbs,
    fat_g: totals.fat,
    fiber_g: totals.fiber,
  };
}

export interface ImportStarterOptions {
  /** Import the hypertrophy PPL template. Defaults to true. */
  split?: boolean;
  /** Import the 5-jar overnight oats recipe. Defaults to true. */
  recipe?: boolean;
}

export interface StarterImportResult {
  workoutTemplate: "inserted" | "updated" | "skipped";
  recipe: "inserted" | "updated" | "skipped";
}

interface ExistingRow {
  id: number;
  is_starter_template: boolean;
}

const USER_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUserId(userId: string): void {
  if (!USER_ID.test(userId)) {
    throw new Error("userId must be the profile uuid");
  }
}

function asId(value: unknown): number {
  const id = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Catalog id is not a positive integer");
  }
  return id;
}

function readError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

async function loadCatalog(
  supabase: IronMacroClient,
  table: "master_exercises" | "master_foods",
  names: readonly string[],
): Promise<CatalogNameRow[]> {
  const { data, error } = await supabase.from(table).select("id, name").in("name", [...names]);
  readError(error);
  return (data ?? []).map((row) => ({ id: asId(row.id), name: row.name }));
}

async function findTemplate(
  supabase: IronMacroClient,
  userId: string,
): Promise<ExistingRow | null> {
  const { data, error } = await supabase
    .from("workout_templates")
    .select("id, is_starter_template")
    .eq("profile_id", userId)
    .eq("slug", HYPERTROPHY_PPL_SLUG)
    .maybeSingle();
  readError(error);
  if (!data) return null;
  return { id: asId(data.id), is_starter_template: data.is_starter_template === true };
}

async function findRecipe(
  supabase: IronMacroClient,
  userId: string,
): Promise<ExistingRow | null> {
  const { data, error } = await supabase
    .from("user_recipes")
    .select("id, is_starter_template")
    .eq("profile_id", userId)
    .eq("name", OVERNIGHT_OATS_NAME)
    .maybeSingle();
  readError(error);
  if (!data) return null;
  return { id: asId(data.id), is_starter_template: data.is_starter_template === true };
}

function uniqueNames(groups: readonly (readonly string[])[]): string[] {
  return [...new Set(groups.flat())];
}

/** True only when this profile has no workout templates and no recipes. */
export async function starterLibraryIsEmpty(
  supabase: IronMacroClient,
  userId: string,
): Promise<boolean> {
  assertUserId(userId);
  const templates = await supabase
    .from("workout_templates")
    .select("id")
    .eq("profile_id", userId)
    .limit(1);
  readError(templates.error);
  if ((templates.data ?? []).length > 0) return false;
  const recipes = await supabase.from("user_recipes").select("id").eq("profile_id", userId).limit(1);
  readError(recipes.error);
  return (recipes.data ?? []).length === 0;
}

export interface StarterTemplateCounts {
  templatesCount: number;
  recipesCount: number;
}

export interface StarterPurgeResult {
  /** Rows removed from workout_templates and user_recipes. */
  removed: number;
  templatesRemoved: number;
  recipesRemoved: number;
}

export interface StarterTemplateItem {
  id: number;
  name: string;
}

export interface StarterTemplateList {
  templates: StarterTemplateItem[];
  recipes: StarterTemplateItem[];
}

/** JetBrains Mono readout. Zero of both is CLEAN. */
export function formatStarterStatus(counts: StarterTemplateCounts): string {
  if (counts.templatesCount === 0 && counts.recipesCount === 0) return "CLEAN";
  return `${countLabel(counts.templatesCount, "SPLIT", "SPLITS")} · ${countLabel(counts.recipesCount, "RECIPE", "RECIPES")} ACTIVE`;
}

/** Remote rows win when they are ahead of the optimistic local copy. A pending purge shows none. */
export function visibleStarterCounts(
  remote: StarterTemplateCounts,
  local: { split: boolean; recipe: boolean },
  purgePending: boolean,
): StarterTemplateCounts {
  if (purgePending) return { templatesCount: 0, recipesCount: 0 };
  return {
    templatesCount: Math.max(remote.templatesCount, local.split ? 1 : 0),
    recipesCount: Math.max(remote.recipesCount, local.recipe ? 1 : 0),
  };
}

/** Names marked is_starter_template, plus a local import that has not reached the server yet. */
export function starterRemovalNames(
  remote: { templates: readonly { name: string }[]; recipes: readonly { name: string }[] },
  local: { splitName?: string | null; recipeName?: string | null },
): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  function add(name: string | null | undefined) {
    const trimmed = name?.trim() ?? "";
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    names.push(trimmed);
  }
  for (const row of remote.templates) add(row.name);
  for (const row of remote.recipes) add(row.name);
  add(local.splitName);
  add(local.recipeName);
  return names;
}

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Starter rows for this profile only. `userId` is the profile uuid stored in `profile_id`.
 * Custom rows (`is_starter_template = false`) are not included.
 */
export async function getStarterTemplateCounts(
  supabase: IronMacroClient,
  userId: string,
): Promise<StarterTemplateCounts> {
  assertUserId(userId);
  const [templatesCount, recipesCount] = await Promise.all([
    countStarterRows(supabase, "workout_templates", userId),
    countStarterRows(supabase, "user_recipes", userId),
  ]);
  return { templatesCount, recipesCount };
}

/**
 * Deletes starter templates and starter recipes for this profile.
 * Hand-entered rows stay. Historical workout_logs and meal_logs stay;
 * their template_id and recipe_id foreign keys are ON DELETE SET NULL.
 */
export async function purgeStarterTemplates(
  supabase: IronMacroClient,
  userId: string,
): Promise<StarterPurgeResult> {
  assertUserId(userId);
  const templatesRemoved = await deleteStarterRows(supabase, "workout_templates", userId);
  const recipesRemoved = await deleteStarterRows(supabase, "user_recipes", userId);
  return {
    removed: templatesRemoved + recipesRemoved,
    templatesRemoved,
    recipesRemoved,
  };
}

/** Starter rows for this profile, by name, so the confirmation can list exactly what will be deleted. */
export async function listStarterTemplates(
  supabase: IronMacroClient,
  userId: string,
): Promise<StarterTemplateList> {
  assertUserId(userId);
  const templates = await supabase
    .from("workout_templates")
    .select("id, name")
    .eq("profile_id", userId)
    .eq("is_starter_template", true);
  readError(templates.error);
  const recipes = await supabase
    .from("user_recipes")
    .select("id, name")
    .eq("profile_id", userId)
    .eq("is_starter_template", true);
  readError(recipes.error);
  return {
    templates: (templates.data ?? []).map((row) => ({ id: asId(row.id), name: row.name })),
    recipes: (recipes.data ?? []).map((row) => ({ id: asId(row.id), name: row.name })),
  };
}

async function countStarterRows(
  supabase: IronMacroClient,
  table: "workout_templates" | "user_recipes",
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("profile_id", userId)
    .eq("is_starter_template", true);
  readError(error);
  if (count == null) throw new Error(`${table} count was not returned`);
  return count;
}

async function deleteStarterRows(
  supabase: IronMacroClient,
  table: "workout_templates" | "user_recipes",
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from(table)
    .delete({ count: "exact" })
    .eq("profile_id", userId)
    .eq("is_starter_template", true);
  readError(error);
  if (count == null) throw new Error(`${table} delete did not return a count`);
  return count;
}

export async function importStarterTemplates(
  supabase: IronMacroClient,
  userId: string,
  options: ImportStarterOptions = {},
): Promise<StarterImportResult> {
  assertUserId(userId);
  const importSplit = options.split !== false;
  const importRecipe = options.recipe !== false;
  const result: StarterImportResult = {
    workoutTemplate: importSplit ? "inserted" : "skipped",
    recipe: importRecipe ? "inserted" : "skipped",
  };

  const days = importSplit
    ? resolveHypertrophyDays(
        await loadCatalog(
          supabase,
          "master_exercises",
          uniqueNames(HYPERTROPHY_PPL_DAYS.flatMap((day) => day.exercises.map((exercise) => exercise.catalogNames))),
        ),
      )
    : null;
  const recipe = importRecipe
    ? resolveOvernightOats(
        await loadCatalog(
          supabase,
          "master_foods",
          uniqueNames(OVERNIGHT_OATS_PER_JAR.map((item) => item.catalogNames)),
        ),
      )
    : null;

  if (days) {
    const existing = await findTemplate(supabase, userId);
    if (existing && !existing.is_starter_template) {
      throw new Error(
        `workout_templates slug ${HYPERTROPHY_PPL_SLUG} already belongs to this profile`,
      );
    }
    const payload = {
      name: HYPERTROPHY_PPL_NAME,
      focus: "hypertrophy" as const,
      is_starter_template: true as const,
      days: days as unknown as Json,
    };
    if (existing) {
      const { error } = await supabase
        .from("workout_templates")
        .update(payload)
        .eq("id", existing.id)
        .eq("profile_id", userId);
      readError(error);
      result.workoutTemplate = "updated";
    } else {
      const { error } = await supabase.from("workout_templates").insert({
        profile_id: userId,
        slug: HYPERTROPHY_PPL_SLUG,
        ...payload,
      });
      readError(error);
      result.workoutTemplate = "inserted";
    }
  }

  if (recipe) {
    const existing = await findRecipe(supabase, userId);
    if (existing && !existing.is_starter_template) {
      throw new Error(`user_recipes name ${OVERNIGHT_OATS_NAME} already belongs to this profile`);
    }
    const recipeRow = {
      ...recipe,
      ingredients: recipe.ingredients as unknown as Json[],
    };
    if (existing) {
      const { error } = await supabase
        .from("user_recipes")
        .update(recipeRow)
        .eq("id", existing.id)
        .eq("profile_id", userId);
      readError(error);
      result.recipe = "updated";
    } else {
      const { error } = await supabase.from("user_recipes").insert({
        profile_id: userId,
        ...recipeRow,
      });
      readError(error);
      result.recipe = "inserted";
    }
  }

  return result;
}
