import { isSupabaseConfigured } from "@ironmacro/db";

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
    };
  };
}

async function mealUserId(db: MealLogClient): Promise<string | null> {
  const { data } = await db.auth.getSession();
  if (data.session?.user.id) return data.session.user.id;
  const persisted = await readPersistedAuthSession();
  return persisted?.userId ?? null;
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
