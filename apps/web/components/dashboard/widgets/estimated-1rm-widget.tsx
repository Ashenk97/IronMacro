"use client";

import { TRACKED_MUSCLES } from "@ironmacro/db";
import { useMemo } from "react";

import { useDashboardTrainingData } from "@/components/dashboard/dashboard-training-context";
import { Measure } from "@/components/measure";
import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import { bestEstimatedOneRepMax, setsTargetingMuscle } from "@/lib/dashboard-training";

export function Estimated1rmWidget() {
  const { ready, sets, notice } = useDashboardTrainingData();
  const selectedMuscle = useDashboardFilterStore((state) => state.selectedMuscle);

  const best = useMemo(
    () => bestEstimatedOneRepMax(setsTargetingMuscle(sets, selectedMuscle)),
    [selectedMuscle, sets],
  );

  if (!ready) return <p className="text-sm text-muted-foreground">Loading 1RM…</p>;

  if (!best) {
    return (
      <p className="text-sm text-muted-foreground">
        {notice ??
          (selectedMuscle
            ? `No estimated 1RM for ${TRACKED_MUSCLES.find((m) => m.id === selectedMuscle)?.label ?? "that muscle"}.`
            : "Log working sets to estimate a 1RM.")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {selectedMuscle ? (
        <p className="font-mono text-[10px] tracking-[0.14em] text-accent uppercase">
          {TRACKED_MUSCLES.find((muscle) => muscle.id === selectedMuscle)?.label}
        </p>
      ) : null}
      <Measure value={best.e1rm} unit="kg e1RM" size="lg" />
      <p className="text-sm text-muted-foreground">
        From {best.exerciseName}: {best.weightKg} kg × {best.reps}
      </p>
    </div>
  );
}
