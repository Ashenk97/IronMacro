"use client";

import { formatPrBadge, TRACKED_MUSCLES } from "@ironmacro/db";
import { useMemo } from "react";

import { useDashboardTrainingData } from "@/components/dashboard/dashboard-training-context";
import { Measure } from "@/components/measure";
import { PrBadge } from "@/components/pr-badge";
import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import { setsTargetingMuscle } from "@/lib/dashboard-training";

export function RecentSetsWidget() {
  const { ready, sets, notice } = useDashboardTrainingData();
  const selectedMuscle = useDashboardFilterStore((state) => state.selectedMuscle);

  const rows = useMemo(() => {
    const filtered = setsTargetingMuscle(sets, selectedMuscle)
      .filter((set) => set.setKind !== "warmup")
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id - left.id)
      .slice(0, 10);
    return filtered;
  }, [selectedMuscle, sets]);

  if (!ready) return <p className="text-sm text-muted-foreground">Loading sets…</p>;

  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {notice ??
          (selectedMuscle
            ? `No recent sets for ${TRACKED_MUSCLES.find((m) => m.id === selectedMuscle)?.label ?? "that muscle"}.`
            : "No working sets in this horizon.")}
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {rows.map((set) => (
        <li
          key={set.id}
          className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-900 pb-3 last:border-0 last:pb-0"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <span className="truncate text-sm">{set.exerciseName}</span>
            <span className="inline-flex items-baseline gap-1.5" data-numeric>
              <Measure value={set.weightKg} unit="kg" size="sm" />
              <span className="text-unit text-muted-foreground">×</span>
              <Measure value={set.reps} unit="reps" size="sm" />
            </span>
          </div>
          {set.isPr && set.prType ? <PrBadge label={formatPrBadge(set.prType, set.reps)} /> : null}
        </li>
      ))}
    </ul>
  );
}
