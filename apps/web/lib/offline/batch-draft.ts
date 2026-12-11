import { clampJars, type MeasureUnit } from "@/lib/batch-scale";
import { readOfflineDocument, writeOfflineDocument } from "@/lib/offline/db";
import type { FoodChoice } from "@/lib/nutrition-db";

const DRAFT_KEY = "batch-prep";

export interface BatchPrepDraftLine {
  food: FoodChoice;
  amount: string;
  unit: MeasureUnit;
}

export interface BatchPrepDraft {
  lines: BatchPrepDraftLine[];
  jars: number;
}

export async function readBatchDraft(): Promise<BatchPrepDraft | null> {
  return parseBatchDraft(await readOfflineDocument<unknown>(DRAFT_KEY));
}

export async function writeBatchDraft(draft: BatchPrepDraft): Promise<void> {
  await writeOfflineDocument(DRAFT_KEY, draft);
}

export function parseBatchDraft(value: unknown): BatchPrepDraft | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { lines?: unknown; jars?: unknown };
  if (!Array.isArray(record.lines) || typeof record.jars !== "number") return null;
  const lines: BatchPrepDraftLine[] = [];
  for (const line of record.lines) {
    if (!line || typeof line !== "object") continue;
    const entry = line as { food?: Partial<FoodChoice>; amount?: unknown; unit?: unknown };
    const food = entry.food;
    if (!food || typeof food.id !== "number" || typeof food.name !== "string") continue;
    if (typeof entry.amount !== "string") continue;
    lines.push({
      food: {
        id: food.id,
        name: food.name,
        brand: typeof food.brand === "string" ? food.brand : null,
        servingSize: typeof food.servingSize === "number" ? food.servingSize : 0,
        servingUnit: typeof food.servingUnit === "string" ? food.servingUnit : "g",
        calories: typeof food.calories === "number" ? food.calories : 0,
        protein: typeof food.protein === "number" ? food.protein : 0,
        carbs: typeof food.carbs === "number" ? food.carbs : 0,
        fat: typeof food.fat === "number" ? food.fat : 0,
        fiber: typeof food.fiber === "number" ? food.fiber : undefined,
      },
      amount: entry.amount,
      unit: entry.unit === "ml" ? "ml" : "g",
    });
  }
  return { lines, jars: clampJars(record.jars) };
}
