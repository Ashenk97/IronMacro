import { barcodeKeys, normalizeBarcode } from "./barcode.ts";
import {
  CATALOG_CACHE_LIMIT,
  type BarcodedFood,
  type CatalogExerciseInput,
  type CatalogIngredientInput,
} from "./types.ts";

const DEFAULT_PAGE_SIZE = 1000;

interface PageResult {
  data: unknown[] | null;
  error: { message: string } | null;
}

interface OrderedPage {
  range(from: number, to: number): PromiseLike<PageResult>;
}

export interface CatalogSource {
  from(table: "master_exercises"): {
    select(columns: string): {
      order(column: string): OrderedPage;
    };
  };
  from(table: "master_foods"): {
    select(columns: string): {
      is(column: string, value: null): {
        order(column: string): OrderedPage;
      };
    };
  };
}

export interface BarcodeCatalogSource {
  from(table: "master_foods"): {
    select(columns: string): {
      not(column: string, operator: "is", value: null): {
        order(column: string): OrderedPage;
      };
      in(column: string, values: readonly string[]): {
        limit(count: number): PromiseLike<PageResult>;
      };
    };
  };
}

export async function collectExercises(
  source: CatalogSource,
  options: { pageSize?: number; limit?: number } = {},
): Promise<CatalogExerciseInput[]> {
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
  const limit = options.limit ?? CATALOG_CACHE_LIMIT;
  const rows: CatalogExerciseInput[] = [];

  for (let from = 0; rows.length < limit; from += pageSize) {
    const { data, error } = await source
      .from("master_exercises")
      .select("id,name,equipment,primary_muscles,gif_url")
      .order("name")
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    for (const value of page) {
      const exercise = normalizeExercise(value);
      if (exercise) rows.push(exercise);
      if (rows.length >= limit) break;
    }
    if (page.length < pageSize) break;
  }

  return rows;
}

export async function collectIngredients(
  source: CatalogSource,
  options: { pageSize?: number; limit?: number } = {},
): Promise<CatalogIngredientInput[]> {
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
  const limit = options.limit ?? CATALOG_CACHE_LIMIT;
  const rows: CatalogIngredientInput[] = [];

  for (let from = 0; rows.length < limit; from += pageSize) {
    const { data, error } = await source
      .from("master_foods")
      .select("id,name,brand,serving_size,serving_unit,calories_kcal,protein_g,carbs_g,fat_g")
      .is("brand", null)
      .order("name")
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    for (const value of page) {
      const ingredient = normalizeIngredient(value);
      if (ingredient) rows.push(ingredient);
      if (rows.length >= limit) break;
    }
    if (page.length < pageSize) break;
  }

  return rows;
}

const BARCODE_COLUMNS = "id,name,brand,barcode,serving_size,serving_unit,calories_kcal,protein_g,carbs_g,fat_g";

export async function collectBarcodedFoods(
  source: BarcodeCatalogSource,
  options: { pageSize?: number; limit?: number } = {},
): Promise<BarcodedFood[]> {
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
  const limit = options.limit ?? CATALOG_CACHE_LIMIT;
  const rows: BarcodedFood[] = [];

  for (let from = 0; rows.length < limit; from += pageSize) {
    const { data, error } = await source
      .from("master_foods")
      .select(BARCODE_COLUMNS)
      .not("barcode", "is", null)
      .order("name")
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    for (const value of page) {
      const food = normalizeBarcodedFood(value);
      if (food) rows.push(food);
      if (rows.length >= limit) break;
    }
    if (page.length < pageSize) break;
  }

  return rows;
}

export async function fetchFoodByBarcode(source: BarcodeCatalogSource, raw: string): Promise<BarcodedFood | null> {
  const keys = barcodeKeys(raw);
  if (keys.length === 0) return null;
  const { data, error } = await source
    .from("master_foods")
    .select(BARCODE_COLUMNS)
    .in("barcode", keys)
    .limit(keys.length);
  if (error) throw new Error(error.message);
  const foods = (data ?? []).map(normalizeBarcodedFood).filter((food): food is BarcodedFood => food !== null);
  return foods.find((food) => food.barcode === keys[0]) ?? foods[0] ?? null;
}

export function normalizeExercise(value: unknown): CatalogExerciseInput | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = Number(row.id);
  const name = text(row.name);
  if (!Number.isInteger(id) || !name) return null;
  const muscles = Array.isArray(row.primary_muscles)
    ? row.primary_muscles.filter((muscle): muscle is string => typeof muscle === "string" && muscle.trim().length > 0)
    : [];
  return {
    id,
    name,
    equipment: text(row.equipment),
    primaryMuscles: muscles,
    gifUrl: httpsUrl(row.gif_url),
  };
}

function httpsUrl(value: unknown): string | null {
  const url = text(value);
  return url && /^https:\/\/\S+$/.test(url) ? url : null;
}

export function normalizeBarcodedFood(value: unknown): BarcodedFood | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const barcode = typeof row.barcode === "string" ? normalizeBarcode(row.barcode) : null;
  const id = Number(row.id);
  const name = text(row.name);
  const servingSize = Number(row.serving_size);
  const calories = Number(row.calories_kcal);
  const protein = Number(row.protein_g);
  const carbs = Number(row.carbs_g);
  const fat = Number(row.fat_g);
  if (!barcode || !Number.isInteger(id) || !name) return null;
  if (![servingSize, calories, protein, carbs, fat].every((amount) => Number.isFinite(amount) && amount >= 0)) {
    return null;
  }
  if (servingSize <= 0) return null;
  return {
    id,
    barcode,
    name,
    brand: text(row.brand),
    servingSize,
    servingUnit: text(row.serving_unit) ?? "g",
    calories,
    protein,
    carbs,
    fat,
  };
}

export function normalizeIngredient(value: unknown): CatalogIngredientInput | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (text(row.brand)) return null;
  const id = Number(row.id);
  const name = text(row.name);
  const servingSize = Number(row.serving_size);
  const calories = Number(row.calories_kcal);
  const protein = Number(row.protein_g);
  const carbs = Number(row.carbs_g);
  const fat = Number(row.fat_g);
  if (!Number.isInteger(id) || !name) return null;
  if (![servingSize, calories, protein, carbs, fat].every((value) => Number.isFinite(value) && value >= 0)) {
    return null;
  }
  if (servingSize <= 0) return null;
  return {
    id,
    name,
    servingSize,
    servingUnit: text(row.serving_unit) ?? "g",
    calories,
    protein,
    carbs,
    fat,
  };
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
