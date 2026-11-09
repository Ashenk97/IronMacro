export const CATALOG_SEARCH_LIMIT = 5000;

export const MUSCLE_FILTERS = [
  { id: "chest", label: "Chest", muscles: ["Pectorals", "Chest", "Pectoralis Major"] },
  {
    id: "back",
    label: "Back",
    muscles: [
      "Lats",
      "Latissimus Dorsi",
      "Upper Back",
      "Traps",
      "Trapezius",
      "Rhomboids",
      "Erector Spinae",
      "Back",
      "Lower Back",
    ],
  },
  {
    id: "legs",
    label: "Legs",
    muscles: [
      "Quads",
      "Quadriceps",
      "Hamstrings",
      "Glutes",
      "Gluteus Maximus",
      "Calves",
      "Adductors",
      "Abductors",
      "Legs",
    ],
  },
  { id: "shoulders", label: "Shoulders", muscles: ["Delts", "Deltoids", "Shoulders", "Rear Delts"] },
  { id: "arms", label: "Arms", muscles: ["Biceps", "Triceps", "Forearms", "Brachialis"] },
  { id: "core", label: "Core", muscles: ["Abs", "Abdominals", "Obliques", "Core"] },
] as const;

export const EQUIPMENT_FILTERS = [
  { id: "barbell", label: "Barbell", values: ["Barbell"] },
  { id: "dumbbell", label: "Dumbbell", values: ["Dumbbell"] },
  { id: "cable", label: "Cable", values: ["Cable"] },
  { id: "bodyweight", label: "Bodyweight", values: ["Bodyweight", "Body Weight"] },
] as const;

export const FOOD_TYPE_FILTERS = [
  { id: "raw", label: "Raw Ingredient" },
  { id: "branded", label: "Branded Product" },
  { id: "recipe", label: "User Custom Recipe" },
] as const;

export type MuscleFilterId = (typeof MUSCLE_FILTERS)[number]["id"];
export type EquipmentFilterId = (typeof EQUIPMENT_FILTERS)[number]["id"];
export type FoodTypeId = (typeof FOOD_TYPE_FILTERS)[number]["id"];
export type CatalogSearchScope = "all" | "exercise" | "ingredient";

export interface CatalogFilterSelection {
  muscles: readonly MuscleFilterId[];
  equipment: readonly EquipmentFilterId[];
  foodTypes: readonly FoodTypeId[];
}

export const EMPTY_CATALOG_FILTERS: CatalogFilterSelection = {
  muscles: [],
  equipment: [],
  foodTypes: [],
};

export interface CatalogEqIn<T> {
  eq(column: string, value: string): T;
  in(column: string, values: readonly string[]): T;
  overlaps(column: string, values: readonly string[]): T;
  is(column: string, value: null): T;
  not(column: string, operator: "is", value: null): T;
}

export interface CatalogRequestPlan {
  exercises: boolean;
  foods: boolean;
  recipes: boolean;
  brand: "raw" | "branded" | "any";
}

const SEARCH_TEXT = /[^\p{L}\p{N}\s'-]/gu;

export function catalogSearchText(query: string): string | null {
  const cleaned = query.replace(SEARCH_TEXT, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length < 2) return null;
  return cleaned.slice(0, 80);
}

export function muscleValues(ids: readonly string[]): string[] {
  return unique(ids.flatMap((id) => MUSCLE_FILTERS.find((filter) => filter.id === id)?.muscles ?? []));
}

export function equipmentValues(ids: readonly string[]): string[] {
  return unique(ids.flatMap((id) => EQUIPMENT_FILTERS.find((filter) => filter.id === id)?.values ?? []));
}

export function muscleIndex(names: readonly string[]): string {
  const cleaned = names.map((name) => name.trim().toLowerCase()).filter((name) => name.length > 0);
  return cleaned.length > 0 ? `|${cleaned.join("|")}|` : "";
}

export function equipmentIndex(equipment: string | null): string {
  return (equipment ?? "").trim().toLowerCase();
}

export function muscleLikeNeedles(ids: readonly string[]): string[] {
  return muscleValues(ids).map((muscle) => `|${muscle.toLowerCase()}|`);
}

export function equipmentLikeNeedles(ids: readonly string[]): string[] {
  return equipmentValues(ids).map((value) => value.toLowerCase());
}

/** One selected equipment value uses .eq(). Several values use .in(). */
export function applyExerciseFilters<T extends CatalogEqIn<T>>(
  query: T,
  filters: { muscles: readonly string[]; equipment: readonly string[] },
): T {
  let next = query;
  const equipment = equipmentValues(filters.equipment);
  if (equipment.length === 1) {
    const [value] = equipment;
    if (value) next = next.eq("equipment", value);
  } else if (equipment.length > 1) {
    next = next.in("equipment", equipment);
  }

  const muscles = muscleValues(filters.muscles);
  if (muscles.length > 0) next = next.overlaps("primary_muscles", muscles);
  return next;
}

/** Raw foods keep brand empty. Branded foods require a brand. */
export function applyFoodFilters<T extends CatalogEqIn<T>>(
  query: T,
  brand: CatalogRequestPlan["brand"],
): T {
  if (brand === "raw") return query.is("brand", null);
  if (brand === "branded") return query.not("brand", "is", null);
  return query;
}

export function catalogRequestPlan(input: {
  text: string;
  scope: CatalogSearchScope;
  muscles: readonly string[];
  equipment: readonly string[];
  foodTypes: readonly string[];
  cachedRaw?: boolean;
}): CatalogRequestPlan {
  const hasText = catalogSearchText(input.text) !== null;
  const exerciseFilters = input.muscles.length > 0 || input.equipment.length > 0;
  const wantsRaw = input.foodTypes.length === 0 ? hasText : input.foodTypes.includes("raw");
  const wantsBranded = input.foodTypes.length === 0 ? hasText : input.foodTypes.includes("branded");
  const foods = input.scope !== "exercise" && (input.cachedRaw ? input.foodTypes.includes("branded") : wantsRaw || wantsBranded);
  const brand: CatalogRequestPlan["brand"] =
    wantsRaw && wantsBranded ? "any" : wantsRaw ? "raw" : wantsBranded ? "branded" : "any";

  return {
    exercises: input.scope !== "ingredient" && (input.cachedRaw ? exerciseFilters : hasText || exerciseFilters),
    foods,
    recipes: input.scope !== "exercise" && input.foodTypes.includes("recipe"),
    brand: foods ? brand : "any",
  };
}

function unique(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}
