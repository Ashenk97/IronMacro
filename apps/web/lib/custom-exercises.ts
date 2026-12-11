"use client";

import {
  addCustomExercise,
  customExercisesProfileWrite,
  dropCustomExerciseLog,
  isSupabaseConfigured,
  practiceActorId,
  readCustomExercises,
  recordCustomExerciseLog,
  removeCustomExercise,
  type CustomExercise,
  type CustomExerciseDraft,
  type CustomExerciseLog,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";

interface QueryError {
  message: string;
  name?: string;
}

interface ProfileTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "profiles"): {
    select(columns: "preferences"): {
      eq(column: "id", value: string): {
        maybeSingle(): Promise<{
          data: { preferences: unknown } | null;
          error: QueryError | null;
        }>;
      };
    };
    update(values: { preferences: Record<string, unknown> }): {
      eq(column: "id", value: string): Promise<{ error: QueryError | null }>;
    };
  };
}

let memory: CustomExercise[] | null = null;

export async function loadCustomExercises(): Promise<CustomExercise[]> {
  if (memory) return memory;
  const loaded = await readPreferences();
  if (!loaded.ok) return [];
  memory = readCustomExercises(loaded.preferences);
  return memory;
}

export async function saveCustomExerciseDraft(
  draft: CustomExerciseDraft,
): Promise<{ exercises: CustomExercise[]; message: string | null }> {
  const loaded = await readPreferences();
  if (!loaded.ok) return { exercises: memory ?? [], message: loaded.message };
  const current = readCustomExercises(loaded.preferences);
  const added = addCustomExercise(current, draft);
  if ("message" in added) return { exercises: current, message: added.message };
  const message = await writePreferences(loaded.preferences, added.exercises);
  return { exercises: added.exercises, message };
}

export async function deleteCustomExercise(id: string): Promise<string | null> {
  const loaded = await readPreferences();
  if (!loaded.ok) return loaded.message;
  const next = removeCustomExercise(readCustomExercises(loaded.preferences), id);
  return writePreferences(loaded.preferences, next);
}

export async function rememberCustomSet(localId: number, log: CustomExerciseLog): Promise<string | null> {
  const loaded = await readPreferences();
  if (!loaded.ok) return loaded.message;
  const next = recordCustomExerciseLog(readCustomExercises(loaded.preferences), localId, log);
  return writePreferences(loaded.preferences, next);
}

export async function forgetCustomSet(localId: number, log: CustomExerciseLog): Promise<string | null> {
  const loaded = await readPreferences();
  if (!loaded.ok) return loaded.message;
  const next = dropCustomExerciseLog(readCustomExercises(loaded.preferences), localId, log);
  return writePreferences(loaded.preferences, next);
}

async function readPreferences(): Promise<{ ok: true; preferences: unknown } | { ok: false; message: string }> {
  if (!configured()) return { ok: false, message: "Supabase is not configured." };
  const db = createClient() as unknown as ProfileTables;
  const { data, error } = await db.auth.getUser();
  const userId = practiceActorId(data.user?.id ?? null);
  if (!userId) {
    if (error && error.name !== "AuthSessionMissingError") return { ok: false, message: error.message };
    return { ok: false, message: "Sign in to save a custom exercise." };
  }
  const profile = await db.from("profiles").select("preferences").eq("id", userId).maybeSingle();
  if (profile.error) return { ok: false, message: profile.error.message };
  return { ok: true, preferences: profile.data?.preferences ?? {} };
}

async function writePreferences(existing: unknown, exercises: readonly CustomExercise[]): Promise<string | null> {
  const db = createClient() as unknown as ProfileTables;
  const { data, error } = await db.auth.getUser();
  const userId = practiceActorId(data.user?.id ?? null);
  if (!userId) return error?.message ?? "Sign in to save a custom exercise.";
  const preferences = customExercisesProfileWrite(existing, exercises);
  const updated = await db.from("profiles").update({ preferences }).eq("id", userId);
  if (updated.error) return updated.error.message;
  memory = [...exercises];
  return null;
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
