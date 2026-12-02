"use client";

import {
  landmarkBarSegments,
  type LandmarkZone,
  type MuscleVolumeLandmark,
} from "@ironmacro/db";
import { useMemo } from "react";

import { Measure } from "@/components/measure";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useVolumeLandmarks } from "@/hooks/use-volume-landmarks";
import { cn } from "cn";

/** Major hypertrophy groups shown on the dashboard (tracked figure ids). */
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

export function VolumeLandmarksCard({ className }: { className?: string }) {
  const { ready, landmarks, notice, signedIn } = useVolumeLandmarks();
  const muscles = useMemo(
    () => landmarks.muscles.filter((muscle) => MAJOR_MUSCLE_IDS.has(muscle.id)),
    [landmarks.muscles],
  );

  return (
    <Card className={cn("h-full justify-between dark:border-zinc-800 dark:bg-black", className)}>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <p className="text-meta text-muted-foreground">Weekly volume landmarks</p>
            <CardTitle>MEV · MAV · MRV</CardTitle>
            <CardDescription>
              {notice ??
                (signedIn
                  ? `Working sets · ${landmarks.start} → ${landmarks.end}`
                  : "Rolling 7-day working sets by target muscle.")}
            </CardDescription>
          </div>
          {landmarks.deloadDue ? (
            <span className="rounded border border-accent/40 px-2 py-1 font-mono text-[10px] tracking-[0.14em] text-accent uppercase">
              Deload due
            </span>
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        {!ready ? (
          <p className="text-sm text-muted-foreground">Loading landmarks…</p>
        ) : (
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {muscles.map((muscle) => (
              <li key={muscle.id}>
                <LandmarkRow muscle={muscle} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function LandmarkRow({ muscle }: { muscle: MuscleVolumeLandmark }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-unit text-muted-foreground">{muscle.label}</span>
        <Measure value={muscle.sets} unit="sets" size="sm" />
      </div>
      <LandmarkBar muscle={muscle} />
      <p className="font-mono text-[10px] tracking-wide text-zinc-500 tabular-nums uppercase">
        MEV {muscle.thresholds.mev} · MAV {muscle.thresholds.mav} · MRV {muscle.thresholds.mrv}
        {muscle.aboveMrv ? " · over" : ""}
      </p>
    </div>
  );
}

function LandmarkBar({ muscle }: { muscle: MuscleVolumeLandmark }) {
  const segments = landmarkBarSegments(muscle.thresholds);
  const fill = Math.round(muscle.progress * 1000) / 10;
  const tip = Math.round(muscle.overreachTip * 1000) / 10;
  const monoFill = Math.max(0, fill - tip);

  return (
    <div
      role="meter"
      aria-label={`${muscle.label} weekly volume`}
      aria-valuemin={0}
      aria-valuemax={muscle.thresholds.mrv}
      aria-valuenow={muscle.sets}
      className="relative h-1 w-full overflow-hidden rounded-full bg-zinc-900"
    >
      {/* Productive / under-MRV fill — monochrome zinc/white */}
      <div
        className={cn("absolute inset-y-0 left-0 rounded-full", fillTone(muscle.zone))}
        style={{ width: `${monoFill}%` }}
      />
      {/* Accent tip once past MRV */}
      {tip > 0 ? (
        <div
          className="absolute inset-y-0 rounded-full bg-accent"
          style={{ left: `${monoFill}%`, width: `${tip}%` }}
        />
      ) : null}
      <SegmentMark at={segments.mev} />
      <SegmentMark at={segments.mav} />
      <SegmentMark at={segments.mrv} />
    </div>
  );
}

function SegmentMark({ at }: { at: number }) {
  return (
    <span
      aria-hidden
      className="absolute top-0 bottom-0 w-px bg-zinc-700/80"
      style={{ left: `${Math.round(at * 1000) / 10}%` }}
    />
  );
}

function fillTone(zone: LandmarkZone): string {
  if (zone === "productive") return "bg-zinc-100";
  if (zone === "high") return "bg-zinc-300";
  if (zone === "overreach") return "bg-zinc-200";
  return "bg-zinc-600";
}
