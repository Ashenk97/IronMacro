"use client";

import {
  muscleFilterLabel,
  TIME_HORIZON_LABELS,
  TIME_HORIZONS,
  type TimeHorizon,
} from "@ironmacro/db";
import { motion } from "framer-motion";
import { useLayoutEffect, useRef, useState } from "react";

import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import { cn } from "cn";

export function TimeHorizonScrubber() {
  const horizon = useDashboardFilterStore((state) => state.horizon);
  const setHorizon = useDashboardFilterStore((state) => state.setHorizon);
  const selectedMuscle = useDashboardFilterStore((state) => state.selectedMuscle);
  const clearMuscle = useDashboardFilterStore((state) => state.clearMuscle);
  const trackRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const active = track.querySelector<HTMLElement>(`[data-horizon="${horizon}"]`);
    if (!active) return;
    setPill({ left: active.offsetLeft, width: active.offsetWidth });
  }, [horizon]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        ref={trackRef}
        role="tablist"
        aria-label="Time horizon"
        className="relative inline-flex items-center gap-0.5 rounded-full border border-zinc-800 bg-zinc-950/80 p-1"
      >
        <motion.span
          aria-hidden
          className="absolute top-1 bottom-1 rounded-full bg-zinc-100 dark:bg-zinc-100"
          animate={{ left: pill.left, width: pill.width }}
          transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.6 }}
          style={{ left: pill.left, width: pill.width }}
        />
        {TIME_HORIZONS.map((value) => (
          <HorizonButton
            key={value}
            value={value}
            active={horizon === value}
            onSelect={setHorizon}
          />
        ))}
      </div>

      {selectedMuscle ? (
        <button
          type="button"
          onClick={clearMuscle}
          className="inline-flex items-center gap-2 rounded-full border border-accent/50 bg-accent/10 px-3 py-1.5 font-mono text-[10px] tracking-[0.14em] text-accent uppercase"
          aria-label={`Clear filter ${muscleFilterLabel(selectedMuscle)}`}
        >
          <span>Filter: {muscleFilterLabel(selectedMuscle)}</span>
          <span aria-hidden>×</span>
        </button>
      ) : null}
    </div>
  );
}

function HorizonButton({
  value,
  active,
  onSelect,
}: {
  value: TimeHorizon;
  active: boolean;
  onSelect: (horizon: TimeHorizon) => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-horizon={value}
      onClick={() => onSelect(value)}
      className={cn(
        "relative z-10 rounded-full px-3 py-1.5 font-mono text-[10px] tracking-[0.16em] uppercase transition-colors",
        active ? "text-zinc-950" : "text-zinc-500 hover:text-zinc-300",
      )}
    >
      {TIME_HORIZON_LABELS[value]}
    </button>
  );
}
