import { isSupabaseConfigured } from "@ironmacro/db";

import { deviceIsOnlineNow } from "@/lib/session-recovery/network";
import { readPersistedAuthSession } from "@/lib/session-recovery/persist";
import { supabase } from "@/lib/supabase";

export interface CustomRecipe {
  id: number;
  name: string;
  portions: number;
  calories: number;
}

export async function loadCustomRecipes(): Promise<{ recipes: CustomRecipe[]; notice: string | null }> {
  const configured = isSupabaseConfigured(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  if (!configured || !supabase) return { recipes: [], notice: null };

  const db = supabase as unknown as RecipeClient;
  const userId = await recipeUserId(db);
  if (!userId) return { recipes: [], notice: "Sign in to load your recipes." };

  const { data, error } = await db
    .from("user_recipes")
    .select("id,name,portions,calories_kcal")
    .eq("profile_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) {
    if (!(await deviceIsOnlineNow())) {
      return { recipes: [], notice: "You're offline. Recipes will load when you reconnect." };
    }
    return { recipes: [], notice: error.message };
  }

  return {
    recipes: (data ?? []).map((row) => ({
      id: Number(row.id),
      name: row.name,
      portions: numberOrZero(row.portions),
      calories: numberOrZero(row.calories_kcal),
    })),
    notice: null,
  };
}

export async function deleteCustomRecipe(id: number): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const db = supabase as unknown as RecipeClient;
  const userId = await recipeUserId(db);
  if (!userId) throw new Error("Sign in to delete a recipe.");
  const { error } = await db.from("user_recipes").delete().eq("id", id).eq("profile_id", userId);
  if (error) throw new Error(error.message);
}

interface RecipeRow {
  id: number;
  name: string;
  portions: number | string;
  calories_kcal: number | string;
}

interface RecipeFilter<T> extends PromiseLike<{ data: T | null; error: { message: string } | null }> {
  eq(column: string, value: string): RecipeFilter<T>;
  order(column: string, options: { ascending: boolean }): RecipeFilter<T>;
  limit(count: number): RecipeFilter<T>;
}

interface RecipeClient {
  auth: {
    getSession(): Promise<{
      data: { session: { user: { id: string } } | null };
    }>;
  };
  from(table: "user_recipes"): {
    select(columns: string): RecipeFilter<RecipeRow[]>;
    delete(): {
      eq(column: "id", value: number): {
        eq(column: "profile_id", value: string): Promise<{ error: { message: string } | null }>;
      };
    };
  };
}

async function recipeUserId(db: RecipeClient): Promise<string | null> {
  const { data } = await db.auth.getSession();
  if (data.session?.user.id) return data.session.user.id;
  const persisted = await readPersistedAuthSession();
  return persisted?.userId ?? null;
}

function numberOrZero(value: number | string | null): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}
