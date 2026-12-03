import { isSupabaseConfigured, readMacroTargets } from "@ironmacro/db";

import { localDateISO } from "@/lib/nutrition";
import { loadDay } from "@/lib/nutrition-db";
import { createClient } from "@/lib/supabase/client";
import { remaining } from "@/lib/telemetry";

export interface TodayBudget {
  signedIn: boolean;
  proteinLeft: number | null;
  calorieLeft: number | null;
}

const EMPTY: TodayBudget = { signedIn: false, proteinLeft: null, calorieLeft: null };

export async function loadTodayBudget(): Promise<TodayBudget> {
  if (
    !isSupabaseConfigured(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    )
  ) {
    return EMPTY;
  }

  const day = await loadDay(localDateISO());
  if (!day.signedIn) return { ...EMPTY, signedIn: false };

  const targets = await readProfileTargets();
  const calories = day.meals.reduce((sum, meal) => sum + meal.calories, 0);
  const protein = day.meals.reduce((sum, meal) => sum + meal.protein, 0);
  return {
    signedIn: true,
    proteinLeft: remaining(protein, targets.protein),
    calorieLeft: remaining(calories, targets.calories),
  };
}

async function readProfileTargets(): Promise<{ calories: number; protein: number }> {
  const db = createClient() as unknown as {
    auth: {
      getUser(): Promise<{ data: { user: { id: string } | null } }>;
    };
    from(table: "profiles"): {
      select(columns: string): {
        eq(column: string, value: string): {
          maybeSingle(): Promise<{ data: { preferences: unknown } | null; error: { message: string } | null }>;
        };
      };
    };
  };
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return readMacroTargets(null);
  const { data, error } = await db.from("profiles").select("preferences").eq("id", auth.user.id).maybeSingle();
  if (error) return readMacroTargets(null);
  return readMacroTargets(data?.preferences ?? null);
}
