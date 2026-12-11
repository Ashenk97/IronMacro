"use client";

import {
  detectPersonalRecords,
  isSupabaseConfigured,
  practiceActorId,
  type PrType,
} from "@ironmacro/db";

import { rememberCustomSet } from "@/lib/custom-exercises";
import { localDateISO } from "@/lib/nutrition";
import { isRetryableOffline } from "@/lib/offline/mutations";
import { browserOnline } from "@/lib/offline/network";
import { enqueueMutation } from "@/lib/offline/queue";
import { createClient } from "@/lib/supabase/client";

export interface PersistWorkoutSetInput {
  exerciseId: number;
  exerciseName: string;
  weightKg: number;
  reps: number;
  setKind: "working" | "dropset";
  setNumber?: number;
}

export interface PersistWorkoutSetResult {
  saved: boolean;
  notice: string | null;
  isPr: boolean;
  prType: PrType | null;
  badge: string | null;
}

interface QueryError {
  message: string;
  name?: string;
}

interface PersistTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "workout_logs"): {
    select(columns: string): {
      eq(column: string, value: string): {
        eq(column: string, value: string): {
          maybeSingle(): PromiseLike<{
            data: { id: number } | null;
            error: QueryError | null;
          }>;
        };
      };
    };
    insert(values: Record<string, unknown>): {
      select(columns: string): {
        single(): PromiseLike<{
          data: { id: number } | null;
          error: QueryError | null;
        }>;
      };
    };
  };
  from(table: "workout_sets"): {
    select(columns: string): FilterChain;
    insert(values: Record<string, unknown>): PromiseLike<{ error: QueryError | null }>;
  };
  from(table: "master_exercises"): {
    select(columns: string): {
      ilike(column: string, value: string): {
        limit(count: number): PromiseLike<{
          data: { id: number; name: string }[] | null;
          error: QueryError | null;
        }>;
      };
      eq(column: string, value: number): {
        maybeSingle(): PromiseLike<{
          data: { id: number; name: string } | null;
          error: QueryError | null;
        }>;
      };
    };
  };
}

interface FilterChain {
  eq(column: string, value: string | number): FilterChain;
  order(column: string, options: { ascending: boolean }): FilterChain;
  limit(count: number): PromiseLike<{
    data:
      | {
          id: number;
          weight_kg: number | string;
          reps: number | string;
          set_number: number;
        }[]
      | null;
    error: QueryError | null;
  }>;
}

/**
 * Persist one logged set to Supabase for the signed-in user.
 * Resolves free-text exercises by exact case-insensitive catalog name when id is 0.
 */
export async function persistWorkoutSet(
  input: PersistWorkoutSetInput,
): Promise<PersistWorkoutSetResult> {
  if (!configured()) {
    return {
      saved: false,
      notice: "Supabase is not configured, so this set stayed local only.",
      isPr: false,
      prType: null,
      badge: null,
    };
  }

  if (!browserOnline()) {
    await enqueueMutation({ kind: "workout-set", input });
    return { saved: true, notice: null, isPr: false, prType: null, badge: null };
  }

  try {
    return await commitWorkoutSet(input);
  } catch (error) {
    if (!isRetryableOffline(error, browserOnline())) {
      return {
        saved: false,
        notice: error instanceof Error ? error.message : "Could not sync that set.",
        isPr: false,
        prType: null,
        badge: null,
      };
    }
    await enqueueMutation({ kind: "workout-set", input });
    return { saved: true, notice: null, isPr: false, prType: null, badge: null };
  }
}

export async function commitWorkoutSet(
  input: PersistWorkoutSetInput,
): Promise<PersistWorkoutSetResult> {
  try {
    const db = createClient() as unknown as PersistTables;
    const { data: auth, error: authError } = await db.auth.getUser();
    if (input.exerciseId < 0) {
      const message = await rememberCustomSet(input.exerciseId, {
        performedOn: localDateISO(),
        weightKg: input.weightKg,
        reps: input.reps,
        setKind: input.setKind,
      });
      if (message) {
        if (isRetryableOffline(new Error(message), browserOnline())) throw new Error(message);
        return { saved: false, notice: message, isPr: false, prType: null, badge: null };
      }
      return { saved: true, notice: null, isPr: false, prType: null, badge: null };
    }

    const userId = practiceActorId(auth.user?.id ?? null);
    if (!userId) {
      if (authError && authError.name !== "AuthSessionMissingError") {
        if (isRetryableOffline(authError, browserOnline())) throw authError;
        throw new Error(authError.message);
      }
      return {
        saved: false,
        notice: "Sign in to sync workout sets.",
        isPr: false,
        prType: null,
        badge: null,
      };
    }

    const exerciseId = await resolveExerciseId(db, input.exerciseId, input.exerciseName);
    if (exerciseId == null) {
      return {
        saved: false,
        notice: `“${input.exerciseName}” is not in the catalog, so it was not synced.`,
        isPr: false,
        prType: null,
        badge: null,
      };
    }

    const day = localDateISO();
    const logId = await ensureTodayLog(db, userId, day);
    const history = await loadExerciseHistory(db, userId, exerciseId);
    const pr = detectPersonalRecords(
      { weightKg: input.weightKg, reps: input.reps },
      history.map((row) => ({ weightKg: Number(row.weight_kg), reps: Number(row.reps) })),
    );
    const setNumber =
      input.setNumber ??
      (history.reduce((max, row) => Math.max(max, Number(row.set_number) || 0), 0) + 1);

    const { error } = await db.from("workout_sets").insert({
      profile_id: userId,
      workout_log_id: logId,
      master_exercise_id: exerciseId,
      set_number: setNumber,
      set_kind: input.setKind === "dropset" ? "dropset" : "working",
      weight_kg: input.weightKg,
      reps: input.reps,
      is_pr: pr.isPr,
      pr_type: pr.prType,
    });
    if (error) throw new Error(error.message);

    return {
      saved: true,
      notice: null,
      isPr: pr.isPr,
      prType: pr.prType,
      badge: pr.badge,
    };
  } catch (error) {
    if (isRetryableOffline(error, browserOnline())) throw error;
    return {
      saved: false,
      notice: error instanceof Error ? error.message : "Could not sync that set.",
      isPr: false,
      prType: null,
      badge: null,
    };
  }
}

async function resolveExerciseId(
  db: PersistTables,
  exerciseId: number,
  exerciseName: string,
): Promise<number | null> {
  if (Number.isInteger(exerciseId) && exerciseId > 0) {
    const { data, error } = await db
      .from("master_exercises")
      .select("id,name")
      .eq("id", exerciseId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return Number(data.id);
  }

  const trimmed = exerciseName.trim();
  if (!trimmed) return null;
  const { data, error } = await db
    .from("master_exercises")
    .select("id,name")
    .ilike("name", trimmed)
    .limit(5);
  if (error) throw new Error(error.message);
  const exact = (data ?? []).find(
    (row) => row.name.trim().toLowerCase() === trimmed.toLowerCase(),
  );
  return exact ? Number(exact.id) : null;
}

async function ensureTodayLog(db: PersistTables, userId: string, day: string): Promise<number> {
  const { data: existing, error: readError } = await db
    .from("workout_logs")
    .select("id")
    .eq("profile_id", userId)
    .eq("performed_on", day)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (existing) return Number(existing.id);

  const { data, error } = await db
    .from("workout_logs")
    .insert({
      profile_id: userId,
      performed_on: day,
      started_at: new Date().toISOString(),
      title: null,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Could not open today’s workout log.");
  return Number(data.id);
}

async function loadExerciseHistory(
  db: PersistTables,
  userId: string,
  exerciseId: number,
): Promise<{ weight_kg: number | string; reps: number | string; set_number: number }[]> {
  const { data, error } = await db
    .from("workout_sets")
    .select("id,weight_kg,reps,set_number")
    .eq("profile_id", userId)
    .eq("master_exercise_id", exerciseId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw new Error(error.message);
  return data ?? [];
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
