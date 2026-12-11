export const CATALOG_CACHE_LIMIT = 5000;

export type CatalogKind = "exercise" | "ingredient" | "recipe";
export type CatalogScope = "all" | "exercise" | "ingredient";

export interface CatalogHit {
  kind: CatalogKind;
  id: number;
  name: string;
  detail: string;
  imageUrl?: string | null;
}

export interface CatalogExerciseInput {
  id: number;
  name: string;
  equipment: string | null;
  primaryMuscles: readonly string[];
  gifUrl?: string | null;
}

export interface CatalogIngredientInput {
  id: number;
  name: string;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** One master_foods row keyed by its UPC or EAN, cached for offline scans. */
export interface BarcodedFood {
  id: number;
  barcode: string;
  name: string;
  brand: string | null;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface CatalogCounts {
  exercises: number;
  ingredients: number;
}
