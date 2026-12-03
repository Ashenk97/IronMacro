import { formatPrBadge, isSupabaseConfigured, practiceActorId, type PrType } from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";

export interface RecentPrRow {
  id: number;
  exerciseName: string;
  weightKg: number;
  reps: number;
  prType: PrType;
  badge: string;
  createdAt: string;
}

export interface RecentPrsResult {
  rows: RecentPrRow[];
  configured: boolean;
  signedIn: boolean;
  notice: string | null;
}

interface QueryError {
  message: string;
  name?: string;
}

interface PrTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "workout_sets"): {
    select(columns: string): Filter<SetPrRow[]>;
  };
  from(table: "master_exercises"): {
    select(columns: string): {
      in(column: string, values: readonly number[]): PromiseLike<{
        data: ExerciseRow[] | null;
        error: QueryError | null;
      }>;
    };
  };
}

interface Filter<T> {
  eq(column: string, value: string | boolean | number): Filter<T>;
  order(column: string, options: { ascending: boolean }): Filter<T>;
  limit(count: number): PromiseLike<{ data: T | null; error: QueryError | null }>;
}

interface SetPrRow {
  id: number;
  master_exercise_id: number;
  weight_kg: number | string;
  reps: number | string;
  pr_type: string | null;
  created_at: string;
}

interface ExerciseRow {
  id: number;
  name: string;
}

const PR_TYPES = new Set(["weight", "reps", "volume", "e1rm"]);

export async function loadRecentPrs(limit = 8): Promise<RecentPrsResult> {
  if (!configured()) {
    return {
      rows: [],
      configured: false,
      signedIn: false,
      notice: "Supabase is not configured, so recent PRs cannot be loaded.",
    };
  }

  try {
    const db = createClient() as unknown as PrTables;
    const { data: auth, error: authError } = await db.auth.getUser();
    const userId = practiceActorId(auth.user?.id ?? null);
    if (!userId) {
      if (authError && authError.name !== "AuthSessionMissingError") {
        throw new Error(authError.message);
      }
      return {
        rows: [],
        configured: true,
        signedIn: false,
        notice: "Sign in to see recent personal records.",
      };
    }

    const { data, error } = await db
      .from("workout_sets")
      .select("id,master_exercise_id,weight_kg,reps,pr_type,created_at")
      .eq("profile_id", userId)
      .eq("is_pr", true)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);

    const sets = data ?? [];
    if (sets.length === 0) {
      return {
        rows: [],
        configured: true,
        signedIn: true,
        notice: "No personal records logged yet.",
      };
    }

    const exerciseIds = [...new Set(sets.map((set) => Number(set.master_exercise_id)))];
    const { data: exercises, error: exerciseError } = await db
      .from("master_exercises")
      .select("id,name")
      .in("id", exerciseIds);
    if (exerciseError) throw new Error(exerciseError.message);

    const names = new Map((exercises ?? []).map((row) => [Number(row.id), row.name]));
    const rows: RecentPrRow[] = [];
    for (const set of sets) {
      const prType = parsePrType(set.pr_type);
      if (!prType) continue;
      const reps = Number(set.reps);
      rows.push({
        id: Number(set.id),
        exerciseName: names.get(Number(set.master_exercise_id)) ?? "Exercise",
        weightKg: Number(set.weight_kg),
        reps,
        prType,
        badge: formatPrBadge(prType, reps),
        createdAt: set.created_at,
      });
    }

    return { rows, configured: true, signedIn: true, notice: null };
  } catch (error) {
    return {
      rows: [],
      configured: true,
      signedIn: false,
      notice: error instanceof Error ? error.message : "Could not load recent PRs.",
    };
  }
}

function parsePrType(value: string | null): PrType | null {
  if (!value || !PR_TYPES.has(value)) return null;
  return value as PrType;
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
