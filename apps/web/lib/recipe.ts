import {
  convertAmount,
  gramsPerMilliliter,
  normalizeUnit,
  type MeasureUnit,
  type ScalableFood,
} from "./batch-scale.ts";

export interface RecipeIngredient {
  food: ScalableFood;
  amount: number;
  unit: MeasureUnit;
}

export interface RecipeLine {
  foodId: number;
  name: string;
  brand: string | null;
  amount: number;
  unit: MeasureUnit;
  /** Fractional catalog servings represented by this amount. */
  servings: number | null;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
}

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface RecipeAggregate {
  lines: RecipeLine[];
  totals: MacroTotals;
  /** False when any measured line cannot be scaled from the catalog serving. */
  totalsComplete: boolean;
}

export interface RecipeInsert {
  name: string;
  portions: number;
  ingredients: { food_id: number; amount: number; unit: MeasureUnit }[];
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

const EMPTY_TOTALS: MacroTotals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };

/** Catalog servings contained in a gram or milliliter measurement. */
export function servingFraction(food: ScalableFood, amount: number, unit: MeasureUnit): number | null {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000) return null;
  if (!Number.isFinite(food.servingSize) || food.servingSize <= 0) return null;
  const foodUnit = normalizeUnit(food.servingUnit);
  if (foodUnit == null) return null;
  if (foodUnit === unit) return amount / food.servingSize;

  const density = gramsPerMilliliter(food.name);
  const grams = convertAmount(amount, unit, "g", density);
  const basis =
    foodUnit === "g" ? food.servingSize : convertAmount(food.servingSize, "ml", "g", density);
  if (grams == null || basis == null || basis <= 0) return null;
  return grams / basis;
}

export function measureLine(ingredient: RecipeIngredient): RecipeLine {
  const fraction = servingFraction(ingredient.food, ingredient.amount, ingredient.unit);
  const scaled = fraction == null ? null : scaleFood(ingredient.food, fraction);
  return {
    foodId: ingredient.food.id,
    name: ingredient.food.name,
    brand: ingredient.food.brand,
    amount: ingredient.amount,
    unit: ingredient.unit,
    servings: fraction == null ? null : round(fraction, 4),
    calories: scaled?.calories ?? null,
    protein: scaled?.protein ?? null,
    carbs: scaled?.carbs ?? null,
    fat: scaled?.fat ?? null,
    fiber: scaled?.fiber ?? null,
  };
}

/** Sum each line's fractional serving into one recipe total. */
export function aggregateRecipe(ingredients: readonly RecipeIngredient[]): RecipeAggregate {
  const lines = ingredients.map(measureLine);
  const totals = lines.reduce<MacroTotals>(
    (total, line) => ({
      calories: total.calories + (line.calories ?? 0),
      protein: total.protein + (line.protein ?? 0),
      carbs: total.carbs + (line.carbs ?? 0),
      fat: total.fat + (line.fat ?? 0),
      fiber: total.fiber + (line.fiber ?? 0),
    }),
    EMPTY_TOTALS,
  );

  return {
    lines,
    totals: roundTotals(totals),
    totalsComplete: lines.length > 0 && lines.every((line) => line.servings != null),
  };
}

export function parsePortions(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0 || value > 100) return null;
  return round(value, 2);
}

export function perPortion(totals: MacroTotals, portions: number): MacroTotals | null {
  const count = parsePortions(portions);
  if (count == null) return null;
  return {
    calories: round(totals.calories / count, 2),
    protein: round(totals.protein / count, 2),
    carbs: round(totals.carbs / count, 2),
    fat: round(totals.fat / count, 2),
    fiber: round(totals.fiber / count, 2),
  };
}

/** The row written to user_recipes. Null until the draft can be aggregated. */
export function recipeInsert(
  name: string,
  portions: number,
  aggregate: RecipeAggregate,
): RecipeInsert | null {
  const trimmed = name.trim();
  const count = parsePortions(portions);
  if (trimmed.length < 1 || trimmed.length > 80 || count == null || !aggregate.totalsComplete) return null;
  return {
    name: trimmed,
    portions: count,
    ingredients: aggregate.lines.flatMap((line) => {
      if (line.servings == null) return [];
      return [{ food_id: line.foodId, amount: line.amount, unit: line.unit }];
    }),
    calories_kcal: aggregate.totals.calories,
    protein_g: aggregate.totals.protein,
    carbs_g: aggregate.totals.carbs,
    fat_g: aggregate.totals.fat,
    fiber_g: aggregate.totals.fiber,
  };
}

function scaleFood(food: ScalableFood, fraction: number): MacroTotals {
  return {
    calories: round(food.calories * fraction, 2),
    protein: round(food.protein * fraction, 2),
    carbs: round(food.carbs * fraction, 2),
    fat: round(food.fat * fraction, 2),
    fiber: round((food.fiber ?? 0) * fraction, 2),
  };
}

function roundTotals(totals: MacroTotals): MacroTotals {
  return {
    calories: round(totals.calories, 2),
    protein: round(totals.protein, 2),
    carbs: round(totals.carbs, 2),
    fat: round(totals.fat, 2),
    fiber: round(totals.fiber, 2),
  };
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
