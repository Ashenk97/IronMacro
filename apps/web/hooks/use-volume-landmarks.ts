"use client";

import { weeklyVolumeLandmarks, type WeeklyVolumeLandmarks } from "@ironmacro/db";
import { useEffect, useState } from "react";

import { loadVolumeLandmarks, type VolumeLandmarksResult } from "@/lib/workout-volume";

export function useVolumeLandmarks(): { ready: boolean } & VolumeLandmarksResult {
  const [result, setResult] = useState<VolumeLandmarksResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadVolumeLandmarks()
      .then((next) => {
        if (!cancelled) setResult(next);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setResult({
          landmarks: weeklyVolumeLandmarks([], new Date()),
          configured: false,
          signedIn: false,
          notice: error instanceof Error ? error.message : "Could not load volume landmarks.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    ready: result !== null,
    landmarks: result?.landmarks ?? emptyLandmarks(),
    configured: result?.configured ?? false,
    signedIn: result?.signedIn ?? false,
    notice: result?.notice ?? null,
  };
}

function emptyLandmarks(): WeeklyVolumeLandmarks {
  return weeklyVolumeLandmarks([], new Date());
}
