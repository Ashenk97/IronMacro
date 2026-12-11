"use client";

import {
  isSupabaseConfigured,
  stampCustomExercises,
  type HeatmapSet,
  type TelemetryCardSet,
} from "@ironmacro/db";

import { loadCustomExercises } from "@/lib/custom-exercises";
import { createClient } from "@/lib/supabase/client";

/** Attach catalog and custom-exercise muscles so the card heatmap can paint. */
export async function enrichTelemetrySets(sets: readonly TelemetryCardSet[]): Promise<TelemetryCardSet[]> {
  const custom = await loadCustomExercises().catch(() => []);
  const stamped = stampCustomExercises(sets.map(asHeatmapSet), custom);
  const ids = [
    ...new Set(
      stamped
        .map((set) => set.exerciseId)
        .filter((id): id is number => id != null && id > 0),
    ),
  ];
  const catalog = await fetchCatalogMuscles(ids);
  return stamped.map((set, index) => {
    const source = sets[index];
    const catalogMuscles = set.exerciseId != null && set.exerciseId > 0 ? catalog.get(set.exerciseId) : undefined;
    return {
      weightKg: source?.weightKg ?? set.weightKg,
      reps: source?.reps ?? set.reps,
      setKind: source?.setKind ?? set.setKind,
      exerciseId: set.exerciseId,
      exerciseName: set.exerciseName,
      prBadge: source?.prBadge,
      muscles: catalogMuscles ?? set.muscles,
      contributions: set.contributions,
    };
  });
}

function asHeatmapSet(set: TelemetryCardSet): HeatmapSet {
  return {
    performedOn: "2000-01-01",
    weightKg: set.weightKg,
    reps: set.reps,
    setKind: set.setKind,
    muscles: set.muscles ?? [],
    contributions: set.contributions,
    exerciseId: set.exerciseId,
    exerciseName: set.exerciseName,
  };
}

async function fetchCatalogMuscles(ids: readonly number[]): Promise<Map<number, string[]>> {
  const muscles = new Map<number, string[]>();
  if (ids.length === 0) return muscles;
  if (
    !isSupabaseConfigured(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    )
  ) {
    return muscles;
  }
  try {
    const db = createClient();
    const { data: auth } = await db.auth.getUser();
    if (!auth.user) return muscles;
    const { data, error } = await db.from("master_exercises").select("id, primary_muscles").in("id", [...ids]);
    if (error || !data) return muscles;
    for (const row of data) {
      muscles.set(row.id, Array.isArray(row.primary_muscles) ? row.primary_muscles : []);
    }
  } catch {
    return muscles;
  }
  return muscles;
}
