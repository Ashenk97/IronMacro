"use client";

import {
  BACK_FIGURE,
  FRONT_FIGURE,
  HEAT_HIGH_COLOR,
  HEAT_LOW_COLOR,
  regionHeat,
  type MuscleFigure,
  type WeeklyMuscleHeat,
} from "@ironmacro/db";
import { useEffect, useState } from "react";

import { HeatmapSkeleton, SkeletonText } from "@/components/skeleton";
import { loadMuscleHeatmap } from "@/lib/workout-volume";
import { formatAmount } from "@/lib/nutrition";

const REST_FILL = "#d6d3d1";

export function MuscleHeatmap() {
  const [heat, setHeat] = useState<WeeklyMuscleHeat | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadMuscleHeatmap()
      .then((result) => {
        if (cancelled) return;
        setHeat(result.heat);
        setNotice(result.notice);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setNotice(error instanceof Error ? error.message : "Could not load training volume.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeId = hovered ?? selected;
  const active = heat && activeId ? regionHeat(heat, activeId) : null;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border p-4">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">Muscle heatmap</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Total weekly volume for the past 7 days. Working sets use weight × reps. Each set counts
          once in the total and in full on every target muscle. Light yellow is the lowest volume
          and deep red is the maximum.
        </p>
        {heat ? (
          <p className="text-sm text-muted-foreground">
            {heat.start} to {heat.end} · {formatAmount(heat.total)} kg
          </p>
        ) : notice ? null : (
          <SkeletonText className="h-5 w-48" />
        )}
        {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
      </div>

      {heat ? (
        <>
          <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
            <Figure
              title="Front"
              figure={FRONT_FIGURE}
              heat={heat}
              activeId={activeId}
              onHover={setHovered}
              onSelect={(id) => setSelected((current) => (current === id ? null : id))}
            />
            <Figure
              title="Back"
              figure={BACK_FIGURE}
              heat={heat}
              activeId={activeId}
              onHover={setHovered}
              onSelect={(id) => setSelected((current) => (current === id ? null : id))}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div
              className="h-2.5 max-w-xs rounded-full"
              style={{ background: `linear-gradient(to right, ${HEAT_LOW_COLOR}, ${HEAT_HIGH_COLOR})` }}
              aria-hidden
            />
            <div className="flex max-w-xs justify-between text-xs text-muted-foreground">
              <span>Low volume</span>
              <span>Maximum volume</span>
            </div>
          </div>

          <p className="text-sm" aria-live="polite">
            {active ? `${active.label} · ${formatAmount(active.volume)} kg` : "Select a muscle to see its volume."}
          </p>
          <ul className="sr-only">
            {heat.regions
              .filter((region) => region.volume > 0)
              .map((region) => (
                <li key={region.id}>
                  {region.label}: {formatAmount(region.volume)} kg
                </li>
              ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Figure © 2022 ELABBASSI Hicham, MIT License.
          </p>
        </>
      ) : notice ? null : (
        <HeatmapSkeleton />
      )}
    </section>
  );
}

function Figure({
  title,
  figure,
  heat,
  activeId,
  onHover,
  onSelect,
}: {
  title: string;
  figure: MuscleFigure;
  heat: WeeklyMuscleHeat;
  activeId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <figure className="flex flex-col items-center gap-2">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      <svg viewBox={figure.viewBox} className="h-80 w-auto" role="img" aria-label={`${title} muscles`}>
        <path d={figure.outline} fill="#fafaf9" stroke="#d6d3d1" strokeWidth={1} pointerEvents="none" />
        {figure.regions.map((region) => {
          const tracked = regionHeat(heat, region.id);
          const fill = tracked?.fill ?? REST_FILL;
          const active = activeId === region.id;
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
              aria-label={`${tracked.label}, ${formatAmount(tracked.volume)} kilograms`}
              aria-pressed={active}
              className="cursor-pointer outline-none"
              onMouseEnter={() => onHover(region.id)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(region.id)}
              onBlur={() => onHover(null)}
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
                  stroke={active ? "#1c1917" : "#a8a29e"}
                  strokeWidth={active ? 2.5 : 0.8}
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
