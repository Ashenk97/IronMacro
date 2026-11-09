import { isSupabaseConfigured } from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";
import { recipeInsert, type RecipeAggregate, type RecipeInsert } from "@/lib/recipe";

export interface SavedRecipe {
  id: number;
  name: string;
  portions: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  ingredients: SavedIngredient[];
}

export interface SavedIngredient {
  foodId: number;
  name: string;
  amount: number;
  unit: string;
  servings: number;
}

export interface RecipeLibrary {
  configured: boolean;
  signedIn: boolean;
  recipes: SavedRecipe[];
  notice: string | null;
}

interface QueryError {
  message: string;
  name?: string;
}

interface QueryResult<T> {
  data: T | null;
  error: QueryError | null;
}

interface Filter<T> extends PromiseLike<QueryResult<T>> {
  eq(column: string, value: string): Filter<T>;
  order(column: string, options: { ascending: boolean }): Filter<T>;
  limit(count: number): Filter<T>;
}

interface RecipeTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "user_recipes"): {
    select(columns: string): Filter<RecipeRow[]>;
    insert(values: Record<string, unknown>): {
      select(columns: string): {
        single(): Promise<QueryResult<RecipeRow>>;
      };
    };
  };
}

interface RecipeRow {
  id: number;
  name: string;
  portions: number | string;
  calories_kcal: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fat_g: number | string;
  fiber_g: number | string;
  ingredients: unknown;
}

const RECIPE_COLUMNS =
  "id,name,portions,calories_kcal,protein_g,carbs_g,fat_g,fiber_g,ingredients";

export async function loadRecipes(): Promise<RecipeLibrary> {
  if (!configured()) {
    return {
      configured: false,
      signedIn: false,
      recipes: [],
      notice: "Supabase is not configured, so recipes cannot be saved yet.",
    };
  }

  try {
    const db = tables();
    const userId = await currentUserId(db);
    if (!userId) {
      return {
        configured: true,
        signedIn: false,
        recipes: [],
        notice: "Sign in to save a recipe.",
      };
    }

    const { data, error } = await db
      .from("user_recipes")
      .select(RECIPE_COLUMNS)
      .eq("profile_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    return {
      configured: true,
      signedIn: true,
      recipes: (data ?? []).map(toSavedRecipe),
      notice: null,
    };
  } catch (error) {
    return {
      configured: true,
      signedIn: false,
      recipes: [],
      notice: error instanceof Error ? error.message : "Could not load recipes.",
    };
  }
}

export async function saveRecipe(
  name: string,
  portions: number,
  aggregate: RecipeAggregate,
): Promise<SavedRecipe> {
  const payload = recipeInsert(name, portions, aggregate);
  if (!payload) throw new Error("Add a name and ingredients with gram or milliliter amounts.");
  const db = tables();
  const userId = await requiredUserId(db);
  const { data, error } = await db
    .from("user_recipes")
    .insert(toRow(userId, payload))
    .select(RECIPE_COLUMNS)
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not save that recipe.");
  return toSavedRecipe(data);
}

function toRow(userId: string, payload: RecipeInsert): Record<string, unknown> {
  return {
    profile_id: userId,
    name: payload.name,
    portions: payload.portions,
    ingredients: payload.ingredients,
    calories_kcal: payload.calories_kcal,
    protein_g: payload.protein_g,
    carbs_g: payload.carbs_g,
    fat_g: payload.fat_g,
    fiber_g: payload.fiber_g,
  };
}

function toSavedRecipe(row: RecipeRow): SavedRecipe {
  return {
    id: Number(row.id),
    name: row.name,
    portions: asNumber(row.portions),
    calories: asNumber(row.calories_kcal),
    protein: asNumber(row.protein_g),
    carbs: asNumber(row.carbs_g),
    fat: asNumber(row.fat_g),
    fiber: asNumber(row.fiber_g),
    ingredients: parseIngredients(row.ingredients),
  };
}

function parseIngredients(value: unknown): SavedIngredient[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const foodId = Number(record.food_id);
    const amount = Number(record.amount);
    const servings = Number(record.servings);
    const name = typeof record.name === "string" ? record.name : "Ingredient";
    const unit = typeof record.unit === "string" ? record.unit : "g";
    if (!Number.isFinite(foodId) || !Number.isFinite(amount)) return [];
    return [{ foodId, name, amount, unit, servings: Number.isFinite(servings) ? servings : 0 }];
  });
}

function tables(): RecipeTables {
  if (!configured()) {
    throw new Error("Add the Supabase URL and publishable key before saving a recipe.");
  }
  return createClient() as unknown as RecipeTables;
}

async function currentUserId(db: RecipeTables): Promise<string | null> {
  const { data, error } = await db.auth.getUser();
  if (data.user) return data.user.id;
  if (error && error.name !== "AuthSessionMissingError") throw new Error(error.message);
  return null;
}

async function requiredUserId(db: RecipeTables): Promise<string> {
  const userId = await currentUserId(db);
  if (!userId) throw new Error("Sign in to save a recipe.");
  return userId;
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

function asNumber(value: number | string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
