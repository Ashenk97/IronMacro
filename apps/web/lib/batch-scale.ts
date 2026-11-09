export const MAX_JARS = 5;

export const PREP_SEARCHES = [
  "Greek yogurt",
  "milk",
  "chia seeds",
  "flax seeds",
  "rolled oats",
  "frozen fruit",
  "honey",
  "peanut butter",
] as const;

export type MeasureUnit = "g" | "ml";

export interface ScalableFood {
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

export interface ServingRatio {
  food: ScalableFood;
  /** Amount of this ingredient in a single jar. */
  amount: number;
  unit: MeasureUnit;
}

export interface ShoppingItem {
  foodId: number;
  name: string;
  brand: string | null;
  perJar: number;
  total: number;
  unit: MeasureUnit;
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

export interface BatchScale {
  jars: number;
  items: ShoppingItem[];
  perJar: MacroTotals;
  batch: MacroTotals;
  totalsComplete: boolean;
}

export interface NutrientSpec {
  amount: number;
  unit: MeasureUnit;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

export interface BatchColumns {
  serving: NutrientSpec;
  batch: NutrientSpec;
  perJar: NutrientSpec;
}

/** Grams in one milliliter, used to turn a per-gram catalog row into a volume. */
const GRAMS_PER_ML: readonly { pattern: RegExp; gramsPerMl: number }[] = [
  { pattern: /\bmilk\b/i, gramsPerMl: 1.03 },
  { pattern: /\bhoney\b/i, gramsPerMl: 1.42 },
];

export function gramsPerMilliliter(name: string): number | null {
  return GRAMS_PER_ML.find((entry) => entry.pattern.test(name))?.gramsPerMl ?? null;
}

export function preferredUnit(name: string): MeasureUnit {
  return gramsPerMilliliter(name) == null ? "g" : "ml";
}

export function clampJars(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_JARS, Math.max(1, Math.round(value)));
}

export function normalizeUnit(unit: string): MeasureUnit | null {
  const value = unit.trim().toLowerCase();
  if (value === "g" || value === "gram" || value === "grams") return "g";
  if (value === "ml" || value === "milliliter" || value === "milliliters") return "ml";
  return null;
}

/** Single serving, batch total, and per-container amounts for one ingredient. */
export function batchColumns(item: ShoppingItem, jars: number): BatchColumns {
  const count = clampJars(jars);
  const serving = divideItem(item, count);
  return {
    serving: { amount: item.perJar, unit: item.unit, ...serving },
    batch: {
      amount: item.total,
      unit: item.unit,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
    },
    perJar: { amount: round(item.total / count, 2), unit: item.unit, ...serving },
  };
}

/**
 * The batch total was edited. Return the single-serving amount in the line's
 * unit so one serving and each container follow that total.
 */
export function amountFromBatchTotal(
  line: Pick<ServingRatio, "food" | "unit">,
  batchTotal: number,
  jars: number,
): number | null {
  if (!Number.isFinite(batchTotal) || batchTotal < 0) return null;
  const perContainer = batchTotal / clampJars(jars);
  const stored = convertAmount(
    perContainer,
    preferredUnit(line.food.name),
    line.unit,
    gramsPerMilliliter(line.food.name),
  );
  if (stored == null || !Number.isFinite(stored) || stored < 0) return null;
  return round(stored, 2);
}

export function scaleBatch(lines: readonly ServingRatio[], jars: number): BatchScale {
  const count = clampJars(jars);
  const items = lines.map((line) => scaleLine(line, count));
  const complete = items.every((item) => item.calories != null);
  const batch = sumMacros(items);
  return {
    jars: count,
    items,
    batch,
    perJar: divideMacros(batch, count),
    totalsComplete: complete,
  };
}

export function convertAmount(
  amount: number,
  from: MeasureUnit,
  to: MeasureUnit,
  gramsPerMl: number | null,
): number | null {
  if (from === to) return amount;
  if (gramsPerMl == null || gramsPerMl <= 0) return null;
  if (from === "ml" && to === "g") return amount * gramsPerMl;
  return amount / gramsPerMl;
}

function scaleLine(line: ServingRatio, jars: number): ShoppingItem {
  const density = gramsPerMilliliter(line.food.name);
  const unit = preferredUnit(line.food.name);
  const perJar = shoppingAmount(line.amount, line.unit, unit, density);
  const factor = macroFactor(line, density);
  const scaled = factor == null ? null : factor * jars;

  return {
    foodId: line.food.id,
    name: line.food.name,
    brand: line.food.brand,
    perJar: perJar == null ? 0 : round(perJar, 2),
    total: perJar == null ? 0 : round(perJar * jars, 2),
    unit: perJar == null ? line.unit : unit,
    calories: scaled == null ? null : round(line.food.calories * scaled, 2),
    protein: scaled == null ? null : round(line.food.protein * scaled, 2),
    carbs: scaled == null ? null : round(line.food.carbs * scaled, 2),
    fat: scaled == null ? null : round(line.food.fat * scaled, 2),
    fiber: scaled == null ? null : round((line.food.fiber ?? 0) * scaled, 2),
  };
}

function macroFactor(line: ServingRatio, gramsPerMl: number | null): number | null {
  if (!Number.isFinite(line.amount) || line.amount < 0) return null;
  const foodUnit = normalizeUnit(line.food.servingUnit);
  if (line.food.servingSize <= 0 || foodUnit == null) return null;
  if (foodUnit === line.unit) return line.amount / line.food.servingSize;

  const grams = convertAmount(line.amount, line.unit, "g", gramsPerMl);
  const basis =
    foodUnit === "g" ? line.food.servingSize : convertAmount(line.food.servingSize, "ml", "g", gramsPerMl);
  if (grams == null || basis == null || basis <= 0) return null;
  return grams / basis;
}

function shoppingAmount(
  amount: number,
  from: MeasureUnit,
  to: MeasureUnit,
  gramsPerMl: number | null,
): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  return convertAmount(amount, from, to, gramsPerMl);
}

function sumMacros(items: readonly ShoppingItem[]): MacroTotals {
  return items.reduce<MacroTotals>(
    (total, item) => ({
      calories: total.calories + (item.calories ?? 0),
      protein: total.protein + (item.protein ?? 0),
      carbs: total.carbs + (item.carbs ?? 0),
      fat: total.fat + (item.fat ?? 0),
      fiber: total.fiber + (item.fiber ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  );
}

function divideItem(
  item: ShoppingItem,
  jars: number,
): Pick<NutrientSpec, "calories" | "protein" | "carbs" | "fat"> {
  if (item.calories == null || item.protein == null || item.carbs == null || item.fat == null) {
    return { calories: null, protein: null, carbs: null, fat: null };
  }
  return {
    calories: round(item.calories / jars, 2),
    protein: round(item.protein / jars, 2),
    carbs: round(item.carbs / jars, 2),
    fat: round(item.fat / jars, 2),
  };
}

function divideMacros(totals: MacroTotals, jars: number): MacroTotals {
  return {
    calories: round(totals.calories / jars, 2),
    protein: round(totals.protein / jars, 2),
    carbs: round(totals.carbs / jars, 2),
    fat: round(totals.fat / jars, 2),
    fiber: round(totals.fiber / jars, 2),
  };
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
