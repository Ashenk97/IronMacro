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

  const muscle = TRACKED_MUSCLES.find((item) => item.id === selectedMuscle)?.label;
  const empty = notice ?? (muscle ? `No estimated 1RM for ${muscle}.` : "Log working sets to estimate a 1RM.");

  return (
    <div className="flex flex-col gap-4">
      {muscle ? (
        <p className="font-mono text-[10px] tracking-[0.14em] text-accent uppercase">{muscle}</p>
      ) : null}
      <div id="one-rm-estimate">
        {!ready ? (
          <p className="text-sm text-muted-foreground">Loading 1RM…</p>
        ) : best ? (
          <Measure value={best.e1rm} unit="kg e1RM" size="lg" />
        ) : (
          <p className="text-sm text-muted-foreground">{empty}</p>
        )}
      </div>
      <p id="one-rm-source" className="text-sm text-muted-foreground">
        {best ? `From ${best.exerciseName}: ${best.weightKg} kg × ${best.reps}` : "No source set in this horizon."}
      </p>
      <p id="one-rm-formula" className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">
        Epley · weight × (1 + reps / 30)
      </p>
    </div>
  );
}
