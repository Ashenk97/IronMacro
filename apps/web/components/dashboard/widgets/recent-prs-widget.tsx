"use client";

import { formatPrBadge, TRACKED_MUSCLES } from "@ironmacro/db";
import { useMemo } from "react";

import { useDashboardTrainingData } from "@/components/dashboard/dashboard-training-context";
import { Measure } from "@/components/measure";
import { PrBadge } from "@/components/pr-badge";
import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import { setsTargetingMuscle } from "@/lib/dashboard-training";

export function RecentPrsWidget() {
  const { ready, sets, notice } = useDashboardTrainingData();
  const selectedMuscle = useDashboardFilterStore((state) => state.selectedMuscle);

  const rows = useMemo(() => {
    return setsTargetingMuscle(sets, selectedMuscle)
      .filter((set) => set.isPr && set.prType)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 8);
  }, [selectedMuscle, sets]);

  if (!ready) return <p className="text-sm text-muted-foreground">Loading PRs…</p>;

  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {notice ??
          (selectedMuscle
            ? `No PRs for ${TRACKED_MUSCLES.find((m) => m.id === selectedMuscle)?.label ?? "that muscle"}.`
            : "No personal records in this horizon.")}
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li
          key={row.id}
          className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-900 pb-3 last:border-0 last:pb-0"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <span className="truncate text-sm">{row.exerciseName}</span>
            <span className="inline-flex items-baseline gap-1.5" data-numeric>
              <Measure value={row.weightKg} unit="kg" size="sm" />
              <span className="text-unit text-muted-foreground">×</span>
              <Measure value={row.reps} unit="reps" size="sm" />
            </span>
          </div>
          {row.prType ? <PrBadge label={formatPrBadge(row.prType, row.reps)} /> : null}
        </li>
      ))}
    </ul>
  );
}
