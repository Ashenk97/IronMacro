"use client";

import {
  BACK_FIGURE,
  FRONT_FIGURE,
  HEAT_HIGH_COLOR,
  HEAT_LOW_COLOR,
  horizonWindow,
  muscleVolumeInWindow,
  regionHeat,
  type MuscleFigure,
  type TrackedMuscleId,
  type WeeklyMuscleHeat,
} from "@ironmacro/db";
import { useMemo, useState } from "react";

import { useDashboardTrainingData } from "@/components/dashboard/dashboard-training-context";
import { HeatmapSkeleton } from "@/components/skeleton";
import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import { formatAmount } from "@/lib/nutrition";
import { cn } from "cn";

const REST_FILL = "#d6d3d1";

export function MuscleHeatmapWidget() {
  const { ready, sets, horizon, notice } = useDashboardTrainingData();
  const selectedMuscle = useDashboardFilterStore((state) => state.selectedMuscle);
  const toggleMuscle = useDashboardFilterStore((state) => state.toggleMuscle);
  const [hovered, setHovered] = useState<string | null>(null);

  const heat = useMemo(() => {
    const window = horizonWindow(horizon);
    return muscleVolumeInWindow(sets, window.start, window.end);
  }, [horizon, sets]);

  const activeId = hovered ?? selectedMuscle;
  const active = activeId ? regionHeat(heat, activeId) : null;

  if (!ready) return <HeatmapSkeleton />;

  return (
    <div className="flex flex-col gap-4">
      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
      <div className="flex items-end justify-center gap-6">
        <CompactFigure
          title="Front"
          figure={FRONT_FIGURE}
          heat={heat}
          activeId={activeId}
          selectedId={selectedMuscle}
          onHover={setHovered}
          onSelect={(id) => toggleMuscle(id as TrackedMuscleId)}
        />
        <CompactFigure
          title="Back"
          figure={BACK_FIGURE}
          heat={heat}
          activeId={activeId}
          selectedId={selectedMuscle}
          onHover={setHovered}
          onSelect={(id) => toggleMuscle(id as TrackedMuscleId)}
        />
      </div>
      <div
        className="h-1.5 max-w-[12rem] rounded-full"
        style={{ background: `linear-gradient(to right, ${HEAT_LOW_COLOR}, ${HEAT_HIGH_COLOR})` }}
        aria-hidden
      />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {active
          ? `${active.label} · ${formatAmount(active.volume)} kg`
          : `${heat.start} → ${heat.end} · ${formatAmount(heat.total)} kg`}
      </p>
    </div>
  );
}

function CompactFigure({
  title,
  figure,
  heat,
  activeId,
  selectedId,
  onHover,
  onSelect,
}: {
  title: string;
  figure: MuscleFigure;
  heat: WeeklyMuscleHeat;
  activeId: string | null;
  selectedId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <figure className="flex flex-col items-center gap-1">
      <figcaption className="text-unit text-muted-foreground">{title}</figcaption>
      <svg viewBox={figure.viewBox} className="h-44 w-auto" role="img" aria-label={`${title} muscles`}>
        <path d={figure.outline} fill="#fafaf9" stroke="#d6d3d1" strokeWidth={1} pointerEvents="none" />
        {figure.regions.map((region) => {
          const tracked = regionHeat(heat, region.id);
          const fill = tracked?.fill ?? REST_FILL;
          const active = activeId === region.id;
          const selected = selectedId === region.id;
          const dimmed = selectedId != null && !selected;
          if (!tracked) {
            return region.paths.map((d, index) => (
              <path key={`${region.id}-${index}`} d={d} fill={REST_FILL} pointerEvents="none" />
            ));
          }
          return (
            <g
              key={region.id}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`Filter ${tracked.label}`}
              className={cn("cursor-pointer outline-none", dimmed && "opacity-35")}
              onMouseEnter={() => onHover(region.id)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelect(region.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(region.id);
                }
              }}
            >
              {region.paths.map((d, index) => (
                <path
                  key={`${region.id}-${index}`}
                  d={d}
                  fill={fill}
                  stroke={active || selected ? "#1c1917" : "#a8a29e"}
                  strokeWidth={active || selected ? 2.2 : 0.7}
                  style={{ fill }}
                />
              ))}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
