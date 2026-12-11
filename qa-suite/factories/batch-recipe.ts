import { hashSeed, mulberry32, round } from "./seed.ts";

export interface RecipeFood {
  name: string;
  unit: "g" | "ml";
  gramsPerMl: number | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface RecipeLine {
  food: string;
  unit: "g" | "ml";
  perJar: number;
  total: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface BatchRecipe {
  seed: string;
  jars: number;
  lines: RecipeLine[];
  batch: { calories: number; protein: number; carbs: number; fat: number };
  perJar: { calories: number; protein: number; carbs: number; fat: number };
  notes: string;
}

const CATALOG: readonly RecipeFood[] = [
  { name: "Rolled oats", unit: "g", gramsPerMl: null, calories: 389, protein: 13.2, carbs: 66.3, fat: 6.9 },
  { name: "Whole milk", unit: "ml", gramsPerMl: 1.03, calories: 61, protein: 3.2, carbs: 4.8, fat: 3.3 },
  { name: "Greek yogurt", unit: "g", gramsPerMl: null, calories: 97, protein: 9, carbs: 3.6, fat: 5 },
  { name: "Whey isolate", unit: "g", gramsPerMl: null, calories: 380, protein: 80, carbs: 6, fat: 3.5 },
  { name: "White rice", unit: "g", gramsPerMl: null, calories: 130, protein: 2.7, carbs: 28, fat: 0.3 },
  { name: "Blueberries", unit: "g", gramsPerMl: null, calories: 57, protein: 0.7, carbs: 14.5, fat: 0.3 },
];

/** Nutrients are per 100 g. Milliliters convert with the food density before the macro factor. */
export function createBatchRecipe(seed: string, jars: number, testRunId?: string): BatchRecipe {
  const count = clampJars(jars);
  const random = mulberry32(hashSeed(`batch:${seed}`));
  const order = CATALOG.map((_, index) => index);
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = order[index] ?? index;
    order[index] = order[swap] ?? swap;
    order[swap] = current;
  }
  const lines: RecipeLine[] = [];

  for (const index of order.slice(0, 3)) {
    const food = CATALOG[index];
    if (!food) continue;
    const perJar = 20 + Math.floor(random() * 81);
    const grams = food.unit === "ml" ? perJar * (food.gramsPerMl ?? 1) : perJar;
    const factor = grams / 100;
    lines.push({
      food: food.name,
      unit: food.unit,
      perJar,
      total: round(perJar * count, 2),
      calories: round(food.calories * factor * count, 2),
      protein: round(food.protein * factor * count, 2),
      carbs: round(food.carbs * factor * count, 2),
      fat: round(food.fat * factor * count, 2),
    });
  }

  const batch = sum(lines);
  return {
    seed,
    jars: count,
    lines,
    batch,
    perJar: {
      calories: round(batch.calories / count, 2),
      protein: round(batch.protein / count, 2),
      carbs: round(batch.carbs / count, 2),
      fat: round(batch.fat / count, 2),
    },
    notes: testRunId ? `qa:${testRunId}` : `qa:batch:${seed}`,
  };
}

export function clampJars(jars: number): number {
  if (!Number.isFinite(jars)) return 1;
  return Math.min(5, Math.max(1, Math.round(jars)));
}

function sum(lines: readonly RecipeLine[]): BatchRecipe["batch"] {
  return lines.reduce(
    (total, line) => ({
      calories: round(total.calories + line.calories, 2),
      protein: round(total.protein + line.protein, 2),
      carbs: round(total.carbs + line.carbs, 2),
      fat: round(total.fat + line.fat, 2),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}
