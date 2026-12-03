"use client";

import {
  hasCompletedTour,
  isSupabaseConfigured,
  readCompletedTours,
  withCompletedTour,
  withoutMicroTours,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";

export interface CompletedToursResult {
  signedIn: boolean;
  configured: boolean;
  /** False when the profile row could not be read, so the tour must stay quiet. */
  available: boolean;
  completed: string[];
}

interface QueryError {
  message: string;
  name?: string;
}

interface TourTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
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

export async function loadCompletedTours(): Promise<CompletedToursResult> {
  if (!configured()) {
    return { signedIn: false, configured: false, available: false, completed: [] };
  }

  try {
    const db = createClient() as unknown as TourTables;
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
  if (!configured()) return;

  try {
    const db = createClient() as unknown as TourTables;
    const userId = await currentUserId(db);
    if (!userId) return;

    const { data, error } = await db.from("profiles").select("completed_tours").eq("id", userId).maybeSingle();
    if (error || !data) return;
    const completed = readCompletedTours(data.completed_tours);
    if (hasCompletedTour(completed, tourId)) return;

    await db.from("profiles").update({ completed_tours: withCompletedTour(completed, tourId) }).eq("id", userId);
    notifyCompletedTours();
  } catch {
    // A failed write leaves the tour unfinished, so the next visit can try again.
  }
}

/** Remove module guides from the profile. Core walkthrough ids are left in place. */
export async function resetMicroTours(): Promise<void> {
  if (!configured()) return;

  try {
    const db = createClient() as unknown as TourTables;
    const userId = await currentUserId(db);
    if (!userId) return;

    const { data, error } = await db.from("profiles").select("completed_tours").eq("id", userId).maybeSingle();
    if (error || !data) return;
    const next = withoutMicroTours(readCompletedTours(data.completed_tours));
    await db.from("profiles").update({ completed_tours: next }).eq("id", userId);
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

async function currentUserId(db: TourTables): Promise<string | null> {
  const { data, error } = await db.auth.getUser();
  if (data.user) return data.user.id;
  if (error && error.name !== "AuthSessionMissingError") throw new Error(error.message);
  return null;
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
