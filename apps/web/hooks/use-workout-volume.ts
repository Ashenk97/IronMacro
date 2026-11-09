"use client";

import { useEffect, useState } from "react";

import { loadWorkoutVolume, type WorkoutVolumeResult } from "@/lib/workout-volume";

export function useWorkoutVolume(): { ready: boolean } & WorkoutVolumeResult {
  const [result, setResult] = useState<WorkoutVolumeResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadWorkoutVolume()
      .then((next) => {
        if (!cancelled) setResult(next);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setResult({
          weeks: [],
          muscles: [],
          configured: false,
          signedIn: false,
          notice: error instanceof Error ? error.message : "Could not load training volume.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    ready: result !== null,
    weeks: result?.weeks ?? [],
    muscles: result?.muscles ?? [],
    configured: result?.configured ?? false,
    signedIn: result?.signedIn ?? false,
    notice: result?.notice ?? null,
  };
}
