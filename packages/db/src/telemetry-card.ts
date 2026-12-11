/**
 * Session poster math for the OLED telemetry card.
 * Tonnage is working weight × reps. Warmups are left out.
 * Muscle fills use the same split as the weekly heatmap.
 */

import {
  muscleVolumeInWindow,
  type HeatmapSet,
  type MuscleContribution,
  type WeeklyMuscleHeat,
} from "./muscle-heat.ts";

export const TELEMETRY_CARD_WIDTH = 1080;
export const TELEMETRY_CARD_HEIGHT = 1350;

const WORKING_KINDS = new Set(["working", "dropset", "backoff", "amrap"]);

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;

export interface TelemetryCardSet {
  weightKg: number;
  reps: number;
  setKind: string;
  muscles?: readonly string[];
  contributions?: readonly MuscleContribution[];
  exerciseId?: number;
  exerciseName?: string;
  prBadge?: string | null;
}

export interface TelemetryCardModel {
  dateLabel: string;
  tonnageKg: number;
  workingSets: number;
  heat: WeeklyMuscleHeat;
  badges: readonly string[];
}

/** Group a finished session into the figures printed on the 1080×1350 card. */
export function buildTelemetryCard(
  sets: readonly TelemetryCardSet[],
  today = new Date(),
  badges: readonly string[] = [],
): TelemetryCardModel {
  const performedOn = formatISODate(today);
  const working = sets.filter(isWorkingSet);
  const heatSets: HeatmapSet[] = working.map((set) => ({
    performedOn,
    weightKg: set.weightKg,
    reps: set.reps,
    setKind: set.setKind,
    muscles: set.muscles ?? [],
    contributions: set.contributions,
    exerciseId: set.exerciseId,
    exerciseName: set.exerciseName,
  }));
  const heat = muscleVolumeInWindow(heatSets, performedOn, performedOn);
  return {
    dateLabel: formatTelemetryDate(today),
    tonnageKg: heat.total,
    workingSets: working.length,
    heat,
    badges: uniqueBadges(badges, working),
  };
}

export function formatTelemetryNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const [whole, fraction] = (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)).split(".");
  const grouped = (whole ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction ? `${grouped}.${fraction}` : grouped;
}

export function formatTelemetryDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  return `${day} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function isWorkingSet(set: TelemetryCardSet): boolean {
  return (
    WORKING_KINDS.has(set.setKind) &&
    Number.isFinite(set.weightKg) &&
    set.weightKg >= 0 &&
    Number.isFinite(set.reps) &&
    set.reps > 0
  );
}

function uniqueBadges(extra: readonly string[], sets: readonly TelemetryCardSet[]): string[] {
  const badges: string[] = [];
  const seen = new Set<string>();
  for (const badge of extra) remember(badges, seen, badge);
  for (const set of sets) remember(badges, seen, set.prBadge);
  return badges;
}

function remember(badges: string[], seen: Set<string>, badge: string | null | undefined) {
  const label = badge?.trim() ?? "";
  if (!label || seen.has(label)) return;
  seen.add(label);
  badges.push(label);
}

function formatISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
