export interface MasterExerciseRow {
  slug: string;
  name: string;
  aliases: string[];
  description: string | null;
  movement_pattern: string | null;
  mechanic: "compound" | "isolation" | null;
  equipment: string | null;
  primary_muscles: string[];
  secondary_muscles: string[];
  is_unilateral: boolean;
  default_rep_min: number;
  default_rep_max: number;
  instructions: string | null;
  gif_url?: string | null;
}

export interface MasterFoodRow {
  slug: string;
  name: string;
  brand: string | null;
  serving_size: number;
  serving_unit: string;
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  sugar_g: number | null;
  sodium_mg: number | null;
  barcode: string | null;
}

interface WgerMuscle {
  name_en?: string | null;
  name?: string | null;
}

interface WgerAlias {
  alias?: string | null;
}

interface WgerNote {
  comment?: string | null;
}

interface WgerTranslation {
  language?: number | null;
  name?: string | null;
  description?: string | null;
  description_source?: string | null;
  aliases?: WgerAlias[] | null;
  notes?: WgerNote[] | null;
}

export interface WgerExercise {
  id?: number | null;
  category?: { name?: string | null } | null;
  muscles?: WgerMuscle[] | null;
  muscles_secondary?: WgerMuscle[] | null;
  equipment?: { name?: string | null }[] | null;
  translations?: WgerTranslation[] | null;
}

export interface OpenFoodFactsProduct {
  code?: string | null;
  product_name?: string | null;
  product_name_en?: string | null;
  generic_name?: string | null;
  brands?: string | null;
  nutriments?: Record<string, unknown> | null;
}

export interface ExerciseDbExercise {
  exerciseId?: string | null;
  id?: string | null;
  name?: string | null;
  gifUrl?: string | null;
  imageUrl?: string | null;
  bodyParts?: string[] | null;
  bodyPart?: string | null;
  equipments?: string[] | null;
  equipment?: string | null;
  targetMuscles?: string[] | null;
  target?: string | null;
  secondaryMuscles?: string[] | null;
  instructions?: string[] | null;
  overview?: string | null;
  exerciseType?: string | null;
  exerciseTypes?: string[] | null;
}

const ENGLISH = 2;
const HYPERTROPHY_REP_MIN = 8;
const HYPERTROPHY_REP_MAX = 15;

const MOVEMENT_PATTERNS: Record<string, string> = {
  Abs: "core",
  Arms: "isolation",
  Back: "pull",
  Calves: "isolation",
  Cardio: "cardio",
  Chest: "push",
  Legs: "squat",
  Shoulders: "push",
};

const BODY_PART_MOVEMENT: Record<string, string> = {
  back: "pull",
  cardio: "cardio",
  chest: "push",
  core: "core",
  "lower arms": "isolation",
  "lower legs": "isolation",
  neck: "isolation",
  shoulders: "push",
  "upper arms": "isolation",
  "upper legs": "squat",
  waist: "core",
};

const UNILATERAL =
  /\b(?:single|one)[ -](?:arm|leg|side)\b|\bunilateral\b|\balternating\b/i;

export function toExercise(exercise: WgerExercise): MasterExerciseRow | null {
  const translation = exercise.translations?.find(
    (item) => item.language === ENGLISH && text(item.name),
  );
  const name = text(translation?.name);
  if (!exercise.id || !name) return null;

  const primaryMuscles = muscleNames(exercise.muscles);
  const secondaryMuscles = muscleNames(exercise.muscles_secondary).filter(
    (muscle) =>
      !primaryMuscles.some((primary) => primary.toLowerCase() === muscle.toLowerCase()),
  );
  const category = text(exercise.category?.name);
  const equipment = equipmentLabel(exercise.equipment);
  const instructions = instructionsFrom(translation);
  const aliases = uniqueTexts(
    (translation?.aliases ?? []).map((alias) => alias.alias),
  ).filter((alias) => alias.toLowerCase() !== name.toLowerCase());

  return {
    slug: `wger-${exercise.id}`,
    name,
    aliases,
    description: category,
    movement_pattern: category ? (MOVEMENT_PATTERNS[category] ?? null) : null,
    mechanic: mechanicFor(category, primaryMuscles.length),
    equipment,
    primary_muscles: primaryMuscles,
    secondary_muscles: secondaryMuscles,
    is_unilateral: UNILATERAL.test(name),
    default_rep_min: HYPERTROPHY_REP_MIN,
    default_rep_max: HYPERTROPHY_REP_MAX,
    instructions,
  };
}

export function toExerciseDb(exercise: ExerciseDbExercise): MasterExerciseRow | null {
  if (typeof exercise !== "object" || exercise === null || Array.isArray(exercise)) return null;

  const id = text(exercise.exerciseId) ?? text(exercise.id);
  const name = text(exercise.name);
  const slug = id ? exerciseSlug(id) : null;
  if (!slug || !name) return null;

  const bodyParts = uniqueTexts([...(exercise.bodyParts ?? []), exercise.bodyPart]);
  const targets = uniqueTexts([...(exercise.targetMuscles ?? []), exercise.target]);
  const primaryMuscles = (targets.length > 0 ? targets : bodyParts).map(displayName);
  const secondaryMuscles = uniqueTexts(exercise.secondaryMuscles ?? [])
    .map(displayName)
    .filter(
      (muscle) =>
        !primaryMuscles.some((primary) => primary.toLowerCase() === muscle.toLowerCase()),
    );
  const equipment = uniqueTexts([...(exercise.equipments ?? []), exercise.equipment])
    .filter((item) => item.toLowerCase() !== "none")
    .map(displayName);
  const types = uniqueTexts([exercise.exerciseType, ...(exercise.exerciseTypes ?? [])]);
  const steps = uniqueTexts((exercise.instructions ?? []).map(cleanInstruction));
  const overview = text(exercise.overview);

  return {
    slug,
    name: displayName(name),
    aliases: [],
    description: overview ?? (bodyParts.length > 0 ? bodyParts.map(displayName).join(", ") : null),
    movement_pattern: movementPattern(bodyParts),
    mechanic: exerciseMechanic(primaryMuscles, secondaryMuscles, bodyParts, types),
    equipment: equipment.length > 0 ? equipment.join(", ") : null,
    primary_muscles: primaryMuscles,
    secondary_muscles: secondaryMuscles,
    is_unilateral: UNILATERAL.test(name),
    default_rep_min: HYPERTROPHY_REP_MIN,
    default_rep_max: HYPERTROPHY_REP_MAX,
    instructions: steps.length > 0 ? steps.join("\n") : null,
    gif_url: gifUrl(text(exercise.gifUrl) ?? gifImage(text(exercise.imageUrl))),
  };
}

export function toFood(product: OpenFoodFactsProduct): MasterFoodRow | null {
  if (typeof product !== "object" || product === null || Array.isArray(product)) return null;
  const code = text(product.code);
  const name =
    text(product.product_name) ??
    text(product.product_name_en) ??
    text(product.generic_name);
  const nutriments = product.nutriments ?? {};
  if (!code || !name) return null;

  const calories = caloriesPer100g(nutriments);
  const protein = nutrientPer100g(nutriments, "proteins");
  const carbs = nutrientPer100g(nutriments, "carbohydrates");
  const fat = nutrientPer100g(nutriments, "fat");
  if (
    !fits(calories, 7, 2) ||
    !fits(protein, 6, 2) ||
    !fits(carbs, 6, 2) ||
    !fits(fat, 6, 2)
  ) {
    return null;
  }

  const fiber = nutrientPer100g(nutriments, "fiber");
  const sugar = nutrientPer100g(nutriments, "sugars");
  const sodiumMg = sodiumMilligrams(nutriments);

  return {
    slug: `off-${code.toLowerCase()}`,
    name,
    brand: text(product.brands),
    serving_size: 100,
    serving_unit: "g",
    calories_kcal: round2(calories),
    protein_g: round2(protein),
    carbs_g: round2(carbs),
    fat_g: round2(fat),
    fiber_g: fits(fiber, 6, 2) ? round2(fiber) : 0,
    sugar_g: fits(sugar, 6, 2) ? round2(sugar) : null,
    sodium_mg: fits(sodiumMg, 8, 2) ? round2(sodiumMg) : null,
    barcode: code,
  };
}

function exerciseSlug(id: string): string | null {
  const suffix = id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return suffix.length > 0 ? `exercisedb-${suffix}` : null;
}

function displayName(value: string): string {
  return value.replace(/\p{L}+(?:['’]\p{L}+)?/gu, (word) => {
    if (word !== word.toLowerCase()) return word;
    return word.charAt(0).toUpperCase() + word.slice(1);
  });
}

function movementPattern(bodyParts: string[]): string | null {
  for (const part of bodyParts) {
    const mapped = BODY_PART_MOVEMENT[part.toLowerCase()];
    if (mapped) return mapped;
  }
  return null;
}

function exerciseMechanic(
  primaryMuscles: string[],
  secondaryMuscles: string[],
  bodyParts: string[],
  types: string[],
): "compound" | "isolation" | null {
  const labels = [...bodyParts, ...types].map((item) => item.toLowerCase());
  if (labels.some((label) => /cardio|stretch|mobility|yoga/.test(label))) return null;
  if (primaryMuscles.length === 0) return null;
  if (primaryMuscles.length > 1 || secondaryMuscles.length > 0) return "compound";
  return "isolation";
}

function cleanInstruction(value: unknown): string | null {
  const step = text(value);
  if (!step) return null;
  return step.replace(/^step:\s*\d+\s*/i, "");
}

function gifImage(value: string | null): string | null {
  if (!value || !/\.gif(?:$|\?)/i.test(value)) return null;
  return value;
}

function gifUrl(value: string | null): string | null {
  if (!value) return null;
  const upgraded = value.replace(/^http:\/\//i, "https://");
  return /^https:\/\/\S+$/i.test(upgraded) ? upgraded : null;
}

function mechanicFor(
  category: string | null,
  primaryMuscleCount: number,
): "compound" | "isolation" | null {
  if (category === "Cardio" || primaryMuscleCount === 0) return null;
  return primaryMuscleCount > 1 ? "compound" : "isolation";
}

function muscleNames(muscles: WgerMuscle[] | null | undefined): string[] {
  return uniqueTexts((muscles ?? []).map((muscle) => muscle.name_en ?? muscle.name));
}

function equipmentLabel(
  equipment: { name?: string | null }[] | null | undefined,
): string | null {
  const names = uniqueTexts(
    (equipment ?? []).map((item) => item.name),
  ).filter((name) => name.toLowerCase() !== "none");
  return names.length > 0 ? names.join(", ") : null;
}

function instructionsFrom(translation: WgerTranslation | undefined): string | null {
  const steps =
    textBlock(translation?.description_source) ??
    textBlock(stripHtml(translation?.description ?? ""));
  const notes = uniqueTexts(
    (translation?.notes ?? []).map((note) => note.comment),
  );
  if (!steps && notes.length === 0) return null;
  if (!steps) return notes.join("\n");
  if (notes.length === 0) return steps;
  return `${steps}\n\nNotes:\n${notes.join("\n")}`;
}

function caloriesPer100g(nutriments: Record<string, unknown>): number | null {
  const kcal = nutrientPer100g(nutriments, "energy-kcal");
  if (kcal !== null) return kcal;
  const kilojoules = nutrientPer100g(nutriments, "energy-kj");
  return kilojoules === null ? null : kilojoules / 4.184;
}

function nutrientPer100g(
  nutriments: Record<string, unknown>,
  key: string,
): number | null {
  return asNumber(nutriments[`${key}_100g`] ?? nutriments[key]);
}

function sodiumMilligrams(nutriments: Record<string, unknown>): number | null {
  const sodiumGrams = nutrientPer100g(nutriments, "sodium");
  if (sodiumGrams !== null) return sodiumGrams * 1000;
  const saltGrams = nutrientPer100g(nutriments, "salt");
  return saltGrams === null ? null : (saltGrams / 2.5) * 1000;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function fits(
  value: number | null,
  precision: number,
  scale: number,
): value is number {
  if (value === null || value < 0) return false;
  const max = 10 ** (precision - scale) - 10 ** -scale;
  return value <= max;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function textBlock(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function uniqueTexts(values: unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const label = text(value);
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(label);
  }
  return result;
}

function stripHtml(html: string): string {
  return html
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}
