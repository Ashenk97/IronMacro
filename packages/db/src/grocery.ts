import {
  formatMetricShopping,
  lookupDensity,
  normalizeToMetric,
  parseKitchenUnit,
  roundMetric,
  type MetricUnit,
} from "./unit-normalize.ts";

export const GROCERY_AISLES = ["Produce", "Dairy", "Dry Goods", "Proteins"] as const;

export type GroceryAisle = (typeof GROCERY_AISLES)[number];

export interface GroceryRecipeIngredient {
  foodId: number;
  name: string;
  amount: number;
  unit: string;
}

export interface PlannedRecipeBatch {
  recipeId: number;
  name: string;
  /** How many jars / bowls / portions of this recipe to prep. */
  servings: number;
  /** Ingredients for a single serving/jar of the recipe. */
  ingredients: readonly GroceryRecipeIngredient[];
}

export interface PantryStock {
  foodId: number;
  amount: number;
  unit: string;
}

export interface AggregatedGroceryNeed {
  foodId: number;
  name: string;
  /** Total required before pantry deduction, in metric. */
  required: number;
  /** Amount already in pantry, converted to the same metric unit. */
  inPantry: number;
  /** max(required - inPantry, 0). */
  toBuy: number;
  unit: MetricUnit;
  aisle: GroceryAisle;
  displayQuantity: string;
}

export interface GroceryAisleGroup {
  aisle: GroceryAisle;
  items: AggregatedGroceryNeed[];
}

const AISLE_RULES: readonly { aisle: GroceryAisle; pattern: RegExp }[] = [
  {
    aisle: "Produce",
    pattern:
      /\b(apple|banana|berr|blueberry|strawberry|raspberry|spinach|kale|lettuce|broccoli|carrot|onion|garlic|tomato|avocado|lemon|lime|fruit|vegetable|pepper|cucumber|zucchini|potato|sweet\s+potato|herb|cilantro|parsley|basil|ginger|celery|mushroom)\b/i,
  },
  {
    aisle: "Dairy",
    pattern: /\b(milk|yogurt|yoghurt|cheese|butter|cream|cottage|kefir|whey)\b/i,
  },
  {
    aisle: "Proteins",
    pattern:
      /\b(chicken|turkey|beef|pork|salmon|tuna|fish|shrimp|egg|tofu|tempeh|protein\s+powder|whey|meat|steak|ground)\b/i,
  },
];

export function classifyGroceryAisle(name: string): GroceryAisle {
  for (const rule of AISLE_RULES) {
    if (rule.pattern.test(name)) return rule.aisle;
  }
  return "Dry Goods";
}

/**
 * Sum identical master_foods IDs across planned recipe batches, then subtract
 * pantry stock marked as "In Pantry".
 */
export function aggregateGroceryList(
  batches: readonly PlannedRecipeBatch[],
  pantry: readonly PantryStock[] = [],
): AggregatedGroceryNeed[] {
  const required = new Map<number, { name: string; amount: number; unit: MetricUnit }>();

  for (const batch of batches) {
    const servings = Number.isFinite(batch.servings) && batch.servings > 0 ? batch.servings : 0;
    if (servings === 0) continue;

    for (const ingredient of batch.ingredients) {
      const normalized = normalizeToMetric(ingredient.amount * servings, ingredient.unit, ingredient.name);
      if (normalized == null || normalized.amount <= 0) continue;

      const current = required.get(ingredient.foodId);
      if (!current) {
        required.set(ingredient.foodId, {
          name: ingredient.name,
          amount: normalized.amount,
          unit: normalized.unit,
        });
        continue;
      }

      const merged = mergeMetric(current.amount, current.unit, normalized.amount, normalized.unit, ingredient.name);
      if (merged == null) continue;
      required.set(ingredient.foodId, {
        name: current.name || ingredient.name,
        amount: merged.amount,
        unit: merged.unit,
      });
    }
  }

  const pantryByFood = new Map<number, PantryStock>();
  for (const stock of pantry) pantryByFood.set(stock.foodId, stock);

  const items: AggregatedGroceryNeed[] = [];
  for (const [foodId, need] of required) {
    const stock = pantryByFood.get(foodId);
    let inPantry = 0;
    if (stock) {
      const pantryMetric = normalizeToMetric(stock.amount, stock.unit, need.name);
      if (pantryMetric) {
        const aligned = mergeMetric(0, need.unit, pantryMetric.amount, pantryMetric.unit, need.name);
        inPantry = aligned?.amount ?? 0;
      }
    }

    const toBuy = Math.max(roundMetric(need.amount - inPantry, need.unit), 0);
    if (toBuy <= 0) continue;

    items.push({
      foodId,
      name: need.name,
      required: roundMetric(need.amount, need.unit),
      inPantry: roundMetric(inPantry, need.unit),
      toBuy,
      unit: need.unit,
      aisle: classifyGroceryAisle(need.name),
      displayQuantity: formatMetricShopping(toBuy, need.unit),
    });
  }

  return items.sort(
    (left, right) =>
      aisleRank(left.aisle) - aisleRank(right.aisle) ||
      left.name.localeCompare(right.name, "en", { sensitivity: "base" }),
  );
}

export function groupGroceryByAisle(items: readonly AggregatedGroceryNeed[]): GroceryAisleGroup[] {
  return GROCERY_AISLES.map((aisle) => ({
    aisle,
    items: items.filter((item) => item.aisle === aisle),
  })).filter((group) => group.items.length > 0);
}

export function deductPantry(
  needs: readonly AggregatedGroceryNeed[],
  pantry: readonly PantryStock[],
): AggregatedGroceryNeed[] {
  return aggregateGroceryList(
    needs.map((need) => ({
      recipeId: need.foodId,
      name: need.name,
      servings: 1,
      ingredients: [
        {
          foodId: need.foodId,
          name: need.name,
          amount: need.required,
          unit: need.unit,
        },
      ],
    })),
    pantry,
  );
}

function mergeMetric(
  leftAmount: number,
  leftUnit: MetricUnit,
  rightAmount: number,
  rightUnit: MetricUnit,
  ingredientName: string,
): { amount: number; unit: MetricUnit } | null {
  if (leftUnit === rightUnit) {
    return { amount: leftAmount + rightAmount, unit: leftUnit };
  }

  const density = lookupDensity(ingredientName);
  if (density != null && density > 0) {
    const leftGrams = leftUnit === "g" ? leftAmount : leftAmount * 1000 * density;
    const rightGrams = rightUnit === "g" ? rightAmount : rightAmount * 1000 * density;
    return { amount: leftGrams + rightGrams, unit: "g" };
  }

  if (leftUnit === "l" && rightUnit === "l") {
    return { amount: leftAmount + rightAmount, unit: "l" };
  }

  return null;
}

function aisleRank(aisle: GroceryAisle): number {
  return GROCERY_AISLES.indexOf(aisle);
}

export { formatMetricShopping, parseKitchenUnit };
