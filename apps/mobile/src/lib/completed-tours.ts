import {
  hasCompletedTour,
  isSupabaseConfigured,
  readCompletedTours,
  withCompletedTour,
  withoutMicroTours,
} from "@ironmacro/db";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { readPersistedAuthSession } from "@/lib/session-recovery/persist";
import { supabase } from "@/lib/supabase";

const LOCAL_TOURS_KEY = "ironmacro.completed-tours";

export interface CompletedToursResult {
  signedIn: boolean;
  configured: boolean;
  /** False when the profile row could not be read, so the tour must stay quiet. */
  available: boolean;
  completed: string[];
}

interface QueryError {
  message: string;
}

interface TourTables {
  auth: {
    getSession(): Promise<{
      data: { session: { user: { id: string } } | null };
    }>;
  };
  from(table: "profiles"): {
    select(columns: string): {
      eq(column: string, value: string): {
        maybeSingle(): Promise<{
          data: { completed_tours: unknown } | null;
          error: QueryError | null;
        }>;
      };
    };
    update(values: { completed_tours: string[] }): {
      eq(column: string, value: string): Promise<{ error: QueryError | null }>;
    };
  };
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

async function currentUserId(db: TourTables): Promise<string | null> {
  const { data } = await db.auth.getSession();
  if (data.session?.user.id) return data.session.user.id;
  const persisted = await readPersistedAuthSession();
  return persisted?.userId ?? null;
}

export async function loadCompletedTours(): Promise<CompletedToursResult> {
  if (!configured() || !supabase) {
    return { signedIn: false, configured: false, available: true, completed: await readLocalTours() };
  }

  try {
    const db = supabase as unknown as TourTables;
    const userId = await currentUserId(db);
    if (!userId) return { signedIn: false, configured: true, available: true, completed: [] };

    const { data, error } = await db.from("profiles").select("completed_tours").eq("id", userId).maybeSingle();
    if (error) return { signedIn: true, configured: true, available: false, completed: [] };
    return {
      signedIn: true,
      configured: true,
      available: true,
      completed: readCompletedTours(data?.completed_tours),
    };
  } catch {
    return { signedIn: false, configured: true, available: false, completed: [] };
  }
}

export async function markTourCompleted(tourId: string): Promise<void> {
  if (!configured() || !supabase) {
    const completed = await readLocalTours();
    if (hasCompletedTour(completed, tourId)) return;
    await AsyncStorage.setItem(LOCAL_TOURS_KEY, JSON.stringify(withCompletedTour(completed, tourId)));
    notifyCompletedTours();
    return;
  }

  try {
    const db = supabase as unknown as TourTables;
    const userId = await currentUserId(db);
    if (!userId) return;

    const { data, error } = await db.from("profiles").select("completed_tours").eq("id", userId).maybeSingle();
    if (error || !data) return;
    const completed = readCompletedTours(data.completed_tours);
    if (hasCompletedTour(completed, tourId)) return;

    await db
      .from("profiles")
      .update({ completed_tours: withCompletedTour(completed, tourId) })
      .eq("id", userId);
    notifyCompletedTours();
  } catch {
    // A failed write leaves the tour unfinished, so the next launch can try again.
  }
}

/** Remove module guides from the profile. Core walkthrough ids are left in place. */
export async function resetMicroTours(): Promise<void> {
  if (!configured() || !supabase) {
    await AsyncStorage.setItem(LOCAL_TOURS_KEY, JSON.stringify(withoutMicroTours(await readLocalTours())));
    notifyCompletedTours();
    return;
  }

  try {
    const db = supabase as unknown as TourTables;
    const userId = await currentUserId(db);
    if (!userId) return;

    const { data, error } = await db.from("profiles").select("completed_tours").eq("id", userId).maybeSingle();
    if (error || !data) return;
    await db
      .from("profiles")
      .update({ completed_tours: withoutMicroTours(readCompletedTours(data.completed_tours)) })
      .eq("id", userId);
    notifyCompletedTours();
  } catch {
    // The list stays as it was. The next attempt can write again.
  }
}

const tourListeners = new Set<() => void>();

export function subscribeCompletedTours(listener: () => void): () => void {
  tourListeners.add(listener);
  return () => tourListeners.delete(listener);
}

function notifyCompletedTours() {
  for (const listener of tourListeners) listener();
}

async function readLocalTours(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_TOURS_KEY);
    if (!raw) return [];
    return readCompletedTours(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}
