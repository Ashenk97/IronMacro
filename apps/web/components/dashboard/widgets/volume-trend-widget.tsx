"use client";

import { horizonWindow, TRACKED_MUSCLES } from "@ironmacro/db";
import { useMemo } from "react";

import { useDashboardTrainingData } from "@/components/dashboard/dashboard-training-context";
import { VolumeTrendChart } from "@/components/volume-trend-chart";
import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import { setsTargetingMuscle } from "@/lib/dashboard-training";
import { toChartSeries, weeklyVolume } from "@/lib/weekly-volume";

export function VolumeTrendWidget() {
  const { ready, sets, horizon, notice } = useDashboardTrainingData();
  const selectedMuscle = useDashboardFilterStore((state) => state.selectedMuscle);

  const points = useMemo(() => {
    const window = horizonWindow(horizon);
    const filtered = setsTargetingMuscle(sets, selectedMuscle);
    const weeks = weeklyVolume(filtered, new Date(), window.weekCount);
    return toChartSeries(weeks, null);
  }, [horizon, selectedMuscle, sets]);

  if (!ready) return <p className="text-sm text-muted-foreground">Loading trend…</p>;

  return (
    <div className="flex flex-col gap-3">
      {selectedMuscle ? (
        <p className="font-mono text-[10px] tracking-[0.14em] text-accent uppercase">
          Filtered · {TRACKED_MUSCLES.find((muscle) => muscle.id === selectedMuscle)?.label}
        </p>
      ) : null}
      <VolumeTrendChart points={points} className="h-56 w-full min-w-0 text-foreground" />
      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
    </div>
  );
}
