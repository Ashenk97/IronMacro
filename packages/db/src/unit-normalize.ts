/**
 * Convert mixed recipe measurements into standardized metric shopping quantities.
 * Solids normalize to grams; liquids prefer liters (with ml stored as liters).
 */

export type KitchenUnit =
  | "g"
  | "kg"
  | "ml"
  | "l"
  | "cup"
  | "tbsp"
  | "tsp"
  | "oz"
  | "lb"
  | "fl_oz";

export type MetricUnit = "g" | "l";

export interface DensityEntry {
  /** Case-insensitive substring / word match against the ingredient name. */
  pattern: RegExp;
  /** Grams per milliliter at typical fridge/pantry temperature. */
  gramsPerMl: number;
}

/**
 * Ingredient density lookup. Extend as catalog foods need volume↔mass conversion.
 * Water baseline is 1.0 g/ml when no entry matches and the unit is already metric volume.
 */
export const INGREDIENT_DENSITIES: readonly DensityEntry[] = [
  { pattern: /\b(whole\s+)?milk\b/i, gramsPerMl: 1.03 },
  { pattern: /\bskim\s+milk\b/i, gramsPerMl: 1.035 },
  { pattern: /\balmond\s+milk\b/i, gramsPerMl: 1.01 },
  { pattern: /\boat\s+milk\b/i, gramsPerMl: 1.02 },
  { pattern: /\byogurt\b|\byoghurt\b/i, gramsPerMl: 1.06 },
  { pattern: /\bhoney\b/i, gramsPerMl: 1.42 },
  { pattern: /\bmaple\s+syrup\b/i, gramsPerMl: 1.37 },
  { pattern: /\bolive\s+oil\b|\bcoconut\s+oil\b|\boil\b/i, gramsPerMl: 0.91 },
  { pattern: /\bpeanut\s+butter\b|\balmond\s+butter\b/i, gramsPerMl: 1.1 },
  { pattern: /\b(rolled\s+)?oats?\b/i, gramsPerMl: 0.4 },
  { pattern: /\brice\b/i, gramsPerMl: 0.85 },
  { pattern: /\bflour\b/i, gramsPerMl: 0.53 },
  { pattern: /\bsugar\b/i, gramsPerMl: 0.85 },
  { pattern: /\bchia\b/i, gramsPerMl: 0.68 },
  { pattern: /\bflax\b/i, gramsPerMl: 0.7 },
  { pattern: /\bprotein\s+powder\b|\bwhey\b/i, gramsPerMl: 0.45 },
  { pattern: /\bwater\b|\bbroth\b|\bstock\b/i, gramsPerMl: 1.0 },
  { pattern: /\begg\s+white\b/i, gramsPerMl: 1.03 },
];

/** US cup / spoon volume in milliliters. */
const VOLUME_TO_ML: Record<Extract<KitchenUnit, "cup" | "tbsp" | "tsp" | "fl_oz" | "ml" | "l">, number> = {
  tsp: 4.92892,
  tbsp: 14.7868,
  cup: 236.588,
  fl_oz: 29.5735,
  ml: 1,
  l: 1000,
};

const MASS_TO_G: Record<Extract<KitchenUnit, "g" | "kg" | "oz" | "lb">, number> = {
  g: 1,
  kg: 1000,
  oz: 28.3495,
  lb: 453.592,
};

export interface NormalizedQuantity {
  /** Amount in grams or liters. */
  amount: number;
  unit: MetricUnit;
  /** True when a density lookup was required for the conversion. */
  usedDensity: boolean;
  densityGramsPerMl: number | null;
}

export function lookupDensity(ingredientName: string): number | null {
  const hit = INGREDIENT_DENSITIES.find((entry) => entry.pattern.test(ingredientName));
  return hit?.gramsPerMl ?? null;
}

export function parseKitchenUnit(unit: string): KitchenUnit | null {
  const value = unit.trim().toLowerCase().replace(/\./g, "");
  if (["g", "gram", "grams"].includes(value)) return "g";
  if (["kg", "kilogram", "kilograms"].includes(value)) return "kg";
  if (["ml", "milliliter", "milliliters", "millilitre", "millilitres"].includes(value)) return "ml";
  if (["l", "liter", "liters", "litre", "litres"].includes(value)) return "l";
  if (["cup", "cups", "c"].includes(value)) return "cup";
  if (["tbsp", "tbs", "tablespoon", "tablespoons"].includes(value)) return "tbsp";
  if (["tsp", "teaspoon", "teaspoons"].includes(value)) return "tsp";
  if (["oz", "ounce", "ounces"].includes(value)) return "oz";
  if (["lb", "lbs", "pound", "pounds"].includes(value)) return "lb";
  if (["fl oz", "floz", "fluid ounce", "fluid ounces"].includes(value)) return "fl_oz";
  return null;
}

/**
 * Normalize a kitchen measurement into grams (solids) or liters (liquids).
 * Volume units without a density entry stay as liters.
 * Mass units always become grams.
 */
export function normalizeToMetric(
  amount: number,
  unit: string | KitchenUnit,
  ingredientName = "",
): NormalizedQuantity | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  const kitchen = typeof unit === "string" ? parseKitchenUnit(unit) : unit;
  if (kitchen == null) return null;

  if (kitchen in MASS_TO_G) {
    const grams = amount * MASS_TO_G[kitchen as keyof typeof MASS_TO_G];
    return { amount: round(grams, 3), unit: "g", usedDensity: false, densityGramsPerMl: null };
  }

  const ml = amount * VOLUME_TO_ML[kitchen as keyof typeof VOLUME_TO_ML];
  const density = lookupDensity(ingredientName);
  if (density != null && density > 0) {
    return {
      amount: round(ml * density, 3),
      unit: "g",
      usedDensity: true,
      densityGramsPerMl: density,
    };
  }

  return {
    amount: round(ml / 1000, 4),
    unit: "l",
    usedDensity: false,
    densityGramsPerMl: null,
  };
}

/** Prefer grams for solids; liters for liquids once above 250 ml. */
export function formatMetricShopping(amount: number, unit: MetricUnit): string {
  if (!Number.isFinite(amount) || amount <= 0) return "0";
  if (unit === "g") {
    if (amount >= 1000) return `${round(amount / 1000, 2)} kg`;
    return `${round(amount, amount >= 100 ? 0 : 1)} g`;
  }
  if (amount < 0.25) return `${round(amount * 1000, amount * 1000 >= 100 ? 0 : 1)} ml`;
  return `${round(amount, 2)} L`;
}

export function roundMetric(amount: number, unit: MetricUnit): number {
  return unit === "g" ? round(amount, 1) : round(amount, 3);
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
