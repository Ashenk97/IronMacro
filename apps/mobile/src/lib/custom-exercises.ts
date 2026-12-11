import {
  addCustomExercise,
  customExercisesProfileWrite,
  dropCustomExerciseLog,
  readCustomExercises,
  recordCustomExerciseLog,
  removeCustomExercise,
  type CustomExercise,
  type CustomExerciseDraft,
  type CustomExerciseLog,
} from "@ironmacro/db";

import { deviceIsOnlineNow } from "@/lib/session-recovery/network";
import { readPersistedAuthSession } from "@/lib/session-recovery/persist";
import { readProfilePreferences, rememberProfilePreferences } from "@/lib/session-recovery/preferences";
import { supabase } from "@/lib/supabase";

interface ProfileGateway {
  from(table: "profiles"): {
    select(columns: "preferences"): {
      eq(column: "id", value: string): {
        maybeSingle(): Promise<{ data: { preferences: unknown } | null; error: { message: string } | null }>;
      };
    };
    update(values: { preferences: Record<string, unknown> }): {
      eq(column: "id", value: string): Promise<{ error: { message: string } | null }>;
    };
  };
}

export async function loadCustomExercises(): Promise<CustomExercise[]> {
  const userId = await localUserId();
  if (!userId) return [];
  const cached = readCustomExercises(await readProfilePreferences(userId));
  if (!supabase || !(await deviceIsOnlineNow())) return cached;
  const profiles = supabase as unknown as ProfileGateway;
  const { data, error } = await profiles.from("profiles").select("preferences").eq("id", userId).maybeSingle();
  if (error || !data) return cached;
  await rememberProfilePreferences(userId, data.preferences);
  return readCustomExercises(data.preferences);
}

export async function saveCustomExerciseDraft(
  draft: CustomExerciseDraft,
): Promise<{ exercises: CustomExercise[]; message: string | null }> {
  const current = await loadCustomExercises();
  const added = addCustomExercise(current, draft);
  if ("message" in added) return { exercises: current, message: added.message };
  const message = await persist(added.exercises);
  return { exercises: added.exercises, message };
}

export async function deleteCustomExercise(id: string): Promise<string | null> {
  const current = await loadCustomExercises();
  return persist(removeCustomExercise(current, id));
}

export async function rememberCustomSet(localId: number, log: CustomExerciseLog): Promise<string | null> {
  const current = await loadCustomExercises();
  return persist(recordCustomExerciseLog(current, localId, log));
}

export async function forgetCustomSet(localId: number, log: CustomExerciseLog): Promise<string | null> {
  const current = await loadCustomExercises();
  return persist(dropCustomExerciseLog(current, localId, log));
}

async function persist(exercises: readonly CustomExercise[]): Promise<string | null> {
  const userId = await localUserId();
  if (!userId) return "Sign in to save a custom exercise.";
  const existing = await readProfilePreferences(userId);
  const preferences = customExercisesProfileWrite(existing, exercises);
  await rememberProfilePreferences(userId, preferences);
  if (!supabase) return null;
  const profiles = supabase as unknown as ProfileGateway;
  const updated = await profiles.from("profiles").update({ preferences }).eq("id", userId);
  if (!updated.error) return null;
  if (!(await deviceIsOnlineNow())) return null;
  return updated.error.message;
}

async function localUserId(): Promise<string | null> {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id) return data.session.user.id;
  }
  const persisted = await readPersistedAuthSession();
  return persisted?.userId ?? null;
}
