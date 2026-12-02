"use client";

import {
  landmarkBarSegments,
  weeklyVolumeLandmarks,
  type LandmarkZone,
  type MuscleVolumeLandmark,
  type TrackedMuscleId,
} from "@ironmacro/db";
import { useMemo } from "react";

import { useDashboardTrainingData } from "@/components/dashboard/dashboard-training-context";
import { Measure } from "@/components/measure";
import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import { cn } from "cn";

const MAJOR_MUSCLE_IDS = new Set([
  "chest",
  "deltoids",
  "upper-back",
  "biceps",
  "triceps",
  "abs",
  "quadriceps",
  "hamstring",
  "gluteal",
  "calves",
]);

export function VolumeLandmarksWidget() {
  const { ready, sets, notice } = useDashboardTrainingData();
  const selectedMuscle = useDashboardFilterStore((state) => state.selectedMuscle);
  const toggleMuscle = useDashboardFilterStore((state) => state.toggleMuscle);

  const landmarks = useMemo(() => weeklyVolumeLandmarks(sets, new Date()), [sets]);
  const muscles = useMemo(
    () => landmarks.muscles.filter((muscle) => MAJOR_MUSCLE_IDS.has(muscle.id)),
    [landmarks.muscles],
  );

  if (!ready) return <p className="text-sm text-muted-foreground">Loading landmarks…</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {landmarks.deloadDue ? (
          <span className="rounded border border-accent/40 px-2 py-1 font-mono text-[10px] tracking-[0.14em] text-accent uppercase">
            Deload due
          </span>
        ) : null}
        {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {muscles.map((muscle) => (
          <li key={muscle.id}>
            <LandmarkRow
              muscle={muscle}
              selected={selectedMuscle === muscle.id}
              dimmed={selectedMuscle != null && selectedMuscle !== muscle.id}
              onSelect={() => toggleMuscle(muscle.id as TrackedMuscleId)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function LandmarkRow({
  muscle,
  selected,
  dimmed,
  onSelect,
}: {
  muscle: MuscleVolumeLandmark;
  selected: boolean;
  dimmed: boolean;
  onSelect: () => void;
}) {
  const segments = landmarkBarSegments(muscle.thresholds);
  const fill = Math.round(muscle.progress * 1000) / 10;
  const tip = Math.round(muscle.overreachTip * 1000) / 10;
  const monoFill = Math.max(0, fill - tip);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex w-full flex-col gap-2 rounded-lg text-left transition-opacity",
        dimmed && "opacity-35",
        selected && "ring-1 ring-accent/50 ring-offset-2 ring-offset-background",
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-unit text-muted-foreground">{muscle.label}</span>
        <Measure value={muscle.sets} unit="sets" size="sm" />
      </div>
      <div
        role="meter"
        aria-label={`${muscle.label} weekly volume`}
        aria-valuemin={0}
        aria-valuemax={muscle.thresholds.mrv}
        aria-valuenow={muscle.sets}
        className="relative h-1 w-full overflow-hidden rounded-full bg-zinc-900"
      >
        <div className={cn("absolute inset-y-0 left-0 rounded-full", fillTone(muscle.zone))} style={{ width: `${monoFill}%` }} />
        {tip > 0 ? (
          <div className="absolute inset-y-0 rounded-full bg-accent" style={{ left: `${monoFill}%`, width: `${tip}%` }} />
        ) : null}
        <span aria-hidden className="absolute top-0 bottom-0 w-px bg-zinc-700/80" style={{ left: `${Math.round(segments.mev * 1000) / 10}%` }} />
        <span aria-hidden className="absolute top-0 bottom-0 w-px bg-zinc-700/80" style={{ left: `${Math.round(segments.mav * 1000) / 10}%` }} />
        <span aria-hidden className="absolute top-0 bottom-0 w-px bg-zinc-700/80" style={{ left: `${Math.round(segments.mrv * 1000) / 10}%` }} />
      </div>
    </button>
  );
}

function fillTone(zone: LandmarkZone): string {
  if (zone === "productive") return "bg-zinc-100";
  if (zone === "high") return "bg-zinc-300";
  if (zone === "overreach") return "bg-zinc-200";
  return "bg-zinc-600";
}
