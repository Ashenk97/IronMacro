/**
 * Shared time-horizon + muscle cross-filter helpers for the bento dashboard.
 */

import type { TrackedMuscleId } from "./muscle-heat.ts";
import { TRACKED_MUSCLES } from "./muscle-heat.ts";

export const TIME_HORIZONS = ["7d", "30d", "90d", "1y", "all"] as const;

export type TimeHorizon = (typeof TIME_HORIZONS)[number];

export const TIME_HORIZON_LABELS: Record<TimeHorizon, string> = {
  "7d": "7D",
  "30d": "30D",
  "90d": "90D",
  "1y": "1Y",
  all: "ALL",
};

/** Widgets that stay bright and react to selectedMuscle. */
export const MUSCLE_FILTER_RELATED_WIDGETS = [
  "muscle-heatmap",
  "volume-landmarks",
  "recent-sets",
  "estimated-1rm",
  "volume-trend",
  "recent-prs",
] as const;

export type MuscleFilterRelatedWidget = (typeof MUSCLE_FILTER_RELATED_WIDGETS)[number];

const RELATED = new Set<string>(MUSCLE_FILTER_RELATED_WIDGETS);

export function isMuscleFilterRelated(widgetId: string): boolean {
  return RELATED.has(widgetId);
}

export interface HorizonWindow {
  horizon: TimeHorizon;
  /** Inclusive start YYYY-MM-DD. Null means unbounded past. */
  start: string | null;
  end: string;
  /** Calendar days spanned (null for ALL). */
  dayCount: number | null;
  /** Monday buckets to chart. */
  weekCount: number;
}

export function horizonWindow(horizon: TimeHorizon, today = new Date()): HorizonWindow {
  const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = formatISODate(endDate);

  switch (horizon) {
    case "7d":
      return {
        horizon,
        start: formatISODate(addDays(endDate, -6)),
        end,
        dayCount: 7,
        weekCount: 2,
      };
    case "30d":
      return {
        horizon,
        start: formatISODate(addDays(endDate, -29)),
        end,
        dayCount: 30,
        weekCount: 5,
      };
    case "90d":
      return {
        horizon,
        start: formatISODate(addDays(endDate, -89)),
        end,
        dayCount: 90,
        weekCount: 13,
      };
    case "1y":
      return {
        horizon,
        start: formatISODate(addDays(endDate, -364)),
        end,
        dayCount: 365,
        weekCount: 52,
      };
    case "all":
      return {
        horizon,
        start: null,
        end,
        dayCount: null,
        weekCount: 52,
      };
  }
}

export function muscleFilterLabel(id: TrackedMuscleId): string {
  const muscle = TRACKED_MUSCLES.find((entry) => entry.id === id);
  return (muscle?.label ?? id).toUpperCase();
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function formatISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
