import { isSupabaseConfigured, practiceActorId } from "@ironmacro/db";

import { deviceIsOnlineNow } from "@/lib/session-recovery/network";
import { readPersistedAuthSession } from "@/lib/session-recovery/persist";
import { supabase } from "@/lib/supabase";

export interface LoggedMeal {
  id: number;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  saved: boolean;
}

export interface FoodChoice {
  id: number;
  name: string;
  brand: string | null;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const FOOD_SEARCH_LIMIT = 12;

export async function loadTodayMealLogs(): Promise<{ meals: LoggedMeal[]; notice: string | null }> {
  const configured = isSupabaseConfigured(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  if (!configured || !supabase) {
    return { meals: [], notice: null };
  }

  const db = supabase as unknown as MealLogClient;
  const userId = await mealUserId(db);
  if (!userId) {
    return { meals: [], notice: "Sign in to load today's meal logs." };
  }

  const day = localDateISO();
  const { data, error } = await db
    .from("meal_logs")
    .select("id,calories_kcal,protein_g,carbs_g,fat_g,food_id")
    .eq("profile_id", userId)
    .eq("eaten_on", day);
  if (error) {
    if (!(await deviceIsOnlineNow())) {
      return { meals: [], notice: "You're offline. Today's meals will load when you reconnect." };
    }
    return { meals: [], notice: error.message };
  }

  const rows = data ?? [];
  const foodIds = [...new Set(rows.map((row) => Number(row.food_id)))];
  const names = new Map<number, string>();
  if (foodIds.length > 0) {
    const { data: foods, error: foodError } = await db.from("master_foods").select("id,name").in("id", foodIds);
    if (foodError) return { meals: [], notice: foodError.message };
    for (const food of foods ?? []) names.set(Number(food.id), food.name);
  }

  return {
    meals: rows.map((row) => ({
      id: Number(row.id),
      name: names.get(Number(row.food_id)) ?? "Food",
      calories: numberOrZero(row.calories_kcal),
      protein: numberOrZero(row.protein_g),
      carbs: numberOrZero(row.carbs_g),
      fat: numberOrZero(row.fat_g),
      saved: true,
    })),
    notice: null,
  };
}

interface MealRow {
  id: number;
  calories_kcal: number | string | null;
  protein_g: number | string | null;
  carbs_g: number | string | null;
  fat_g: number | string | null;
  food_id: number;
}

interface FoodRow {
  id: number;
  name: string;
  brand: string | null;
  serving_size: number | string | null;
  serving_unit: string | null;
  calories_kcal: number | string | null;
  protein_g: number | string | null;
  carbs_g: number | string | null;
  fat_g: number | string | null;
}

interface MealLogClient {
  auth: {
    getSession(): Promise<{
      data: { session: { user: { id: string } } | null };
    }>;
  };
  from(table: "meal_logs"): {
    select(columns: string): {
      eq(column: string, value: string): {
        eq(column: string, value: string): Promise<{
          data: MealRow[] | null;
          error: { message: string } | null;
        }>;
      };
    };
    insert(row: {
      profile_id: string;
      food_id: number;
      eaten_on: string;
      meal_slot: string;
      servings: number;
    }): {
      select(columns: string): {
        single(): Promise<{
          data: MealRow | null;
          error: { message: string } | null;
        }>;
      };
    };
    delete(): {
      eq(column: "id", value: number): {
        eq(column: "profile_id", value: string): Promise<{
          error: { message: string } | null;
        }>;
      };
    };
  };
  from(table: "master_foods"): {
    select(columns: string): {
      in(column: string, values: number[]): Promise<{
        data: { id: number; name: string }[] | null;
        error: { message: string } | null;
      }>;
      ilike(column: string, pattern: string): {
        order(column: string, options: { ascending: boolean }): {
          limit(count: number): Promise<{
            data: FoodRow[] | null;
            error: { message: string } | null;
          }>;
        };
      };
      eq(column: string, value: number): {
        maybeSingle(): Promise<{
          data: FoodRow | null;
          error: { message: string } | null;
        }>;
      };
    };
  };
}

async function mealUserId(db: MealLogClient): Promise<string | null> {
  const { data } = await db.auth.getSession();
  if (data.session?.user.id) return practiceActorId(data.session.user.id);
  const persisted = await readPersistedAuthSession();
  return practiceActorId(persisted?.userId ?? null);
}

function localDateISO(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function numberOrZero(value: number | string | null): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export async function deleteMealLog(id: number): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const db = supabase as unknown as MealLogClient;
  const userId = await mealUserId(db);
  if (!userId) throw new Error("Sign in to delete a meal.");
  const { error } = await db.from("meal_logs").delete().eq("id", id).eq("profile_id", userId);
  if (error) throw new Error(error.message);
}

export async function searchFoods(query: string): Promise<FoodChoice[]> {
  const text = query.trim();
  if (text.length < 2 || !supabase) return [];

  const db = supabase as unknown as MealLogClient;
  const userId = await mealUserId(db);
  if (!userId) return [];

  const { data, error } = await db
    .from("master_foods")
    .select("id,name,brand,serving_size,serving_unit,calories_kcal,protein_g,carbs_g,fat_g")
    .ilike("name", `%${text}%`)
    .order("name", { ascending: true })
    .limit(FOOD_SEARCH_LIMIT);
  if (error) throw new Error(error.message);

  return (data ?? []).map(toFoodChoice);
}

export async function getFoodById(id: number): Promise<FoodChoice | null> {
  if (!supabase) return null;
  const db = supabase as unknown as MealLogClient;
  const { data, error } = await db
    .from("master_foods")
    .select("id,name,brand,serving_size,serving_unit,calories_kcal,protein_g,carbs_g,fat_g")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toFoodChoice(data) : null;
}

export async function addMealLog(input: {
  day: string;
  mealSlot: "breakfast" | "lunch" | "dinner" | "snack";
  food: FoodChoice;
  servings: number;
}): Promise<LoggedMeal> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const db = supabase as unknown as MealLogClient;
  const userId = await mealUserId(db);
  if (!userId) throw new Error("Sign in to log a meal.");

  const { data, error } = await db
    .from("meal_logs")
    .insert({
      profile_id: userId,
      food_id: input.food.id,
      eaten_on: input.day,
      meal_slot: input.mealSlot,
      servings: input.servings,
    })
    .select("id,calories_kcal,protein_g,carbs_g,fat_g,food_id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not log that meal.");

  return {
    id: Number(data.id),
    name: input.food.name,
    calories: numberOrZero(data.calories_kcal),
    protein: numberOrZero(data.protein_g),
    carbs: numberOrZero(data.carbs_g),
    fat: numberOrZero(data.fat_g),
    saved: true,
  };
}

function toFoodChoice(row: FoodRow): FoodChoice {
  return {
    id: Number(row.id),
    name: row.name,
    brand: row.brand ?? null,
    servingSize: numberOrZero(row.serving_size) || 1,
    servingUnit: row.serving_unit ?? "serving",
    calories: numberOrZero(row.calories_kcal),
    protein: numberOrZero(row.protein_g),
    carbs: numberOrZero(row.carbs_g),
    fat: numberOrZero(row.fat_g),
  };
}
