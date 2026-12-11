"use client";

import { brand } from "@ironmacro/config";
import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";

import { Measure } from "@/components/measure";
import { PressScale } from "@/components/press-scale";
import { AnalyticsSkeleton, HeatmapSkeleton } from "@/components/skeleton";
import { VolumeTrendChart } from "@/components/volume-trend-chart";
import { useWorkoutVolume } from "@/hooks/use-workout-volume";
import { formatAmount } from "@/lib/nutrition";
import {
  muscleLabel,
  overloadComparison,
  toChartSeries,
  weekChange,
} from "@/lib/weekly-volume";

const MuscleHeatmap = dynamic(
  () => import("@/components/muscle-heatmap").then((mod) => mod.MuscleHeatmap),
  { ssr: false, loading: () => <HeatmapSkeleton /> },
);

export function AnalyticsDashboard() {
  const { ready, weeks, muscles, notice } = useWorkoutVolume();
  const [muscle, setMuscle] = useState<string | null>(null);
  const selected = muscle && muscles.some((entry) => entry.name === muscle) ? muscle : null;
  const points = toChartSeries(weeks, selected);
  const current = points.at(-1)?.volume ?? 0;
  const previous = points.at(-2)?.volume ?? 0;
  const change = weekChange(current, previous);
  const trend = overloadComparison(points);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-col gap-2">
        <p className="text-meta text-muted-foreground">{brand.name}</p>
        <h1 className="text-page-title">Training volume</h1>
        <p className="max-w-2xl text-muted-foreground">
          Weekly working volume is sets × reps × weight, in kilograms. Each set counts once in the
          total. A set is also counted in full for every primary muscle. The dashed line is the
          4-week average, the progressive-overload trend.
        </p>
      </header>

      <div id="heatmap">
        <MuscleHeatmap />
      </div>

      <div id="programs" className="flex flex-col gap-8">
      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}

      {!ready ? (
        <AnalyticsSkeleton />
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <Stat label="This week" value={`${formatAmount(current)} kg`} />
            <Stat label="Last week" value={`${formatAmount(previous)} kg`} />
            <Stat label="Change" value={changeText(change.difference, change.percent)} />
          </section>

          <section className="flex flex-col gap-4 rounded-xl border border-border p-4">
            <div className="flex flex-col gap-3">
              <h2 className="text-section-title">
                {selected ? muscleLabel(selected) : "All muscles"} · 12 weeks
              </h2>
              <div className="flex flex-wrap gap-2">
                <MuscleButton active={selected === null} onClick={() => setMuscle(null)}>
                  All muscles
                </MuscleButton>
                {muscles.map((entry) => (
                  <MuscleButton
                    key={entry.name}
                    active={selected === entry.name}
                    onClick={() => setMuscle(entry.name)}
                  >
                    {muscleLabel(entry.name)} · {formatAmount(entry.total)} kg
                  </MuscleButton>
                ))}
              </div>
            </div>
            <VolumeTrendChart points={points} />
            <p className="text-sm text-muted-foreground">{overloadText(trend)}</p>
          </section>
        </>
      )}
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const match = /^([\d.,]+)\s*(.*)$/.exec(value.trim());
  const figure = match?.[1];
  const unit = match?.[2]?.trim();
  return (
    <PressScale>
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-unit text-muted-foreground">{label}</p>
      <p className="mt-1">
        {figure && unit ? (
          <Measure value={figure} unit={unit} size="lg" />
        ) : (
          <span className="text-figure">{value}</span>
        )}
      </p>
    </div>
    </PressScale>
  );
}

function MuscleButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-sm ${
        active ? "border-foreground bg-foreground text-background" : "border-border bg-background"
      }`}
    >
      {children}
    </button>
  );
}

function changeText(difference: number, percent: number | null): string {
  if (difference === 0) return "No change";
  const direction = difference > 0 ? "Up" : "Down";
  const amount = `${formatAmount(Math.abs(difference))} kg`;
  if (percent == null) return `${direction} ${amount}`;
  return `${direction} ${amount} · ${formatAmount(Math.abs(percent))}%`;
}

function overloadText(trend: { latest: number; difference: number } | null): string {
  if (!trend) return "The 4-week average appears once four weeks are in view.";
  const latest = `${formatAmount(trend.latest)} kg`;
  if (trend.difference > 0) {
    return `4-week average is ${latest}, up ${formatAmount(trend.difference)} kg from the previous block.`;
  }
  if (trend.difference < 0) {
    return `4-week average is ${latest}, down ${formatAmount(Math.abs(trend.difference))} kg from the previous block.`;
  }
  return `4-week average is ${latest}, level with the previous block.`;
}
