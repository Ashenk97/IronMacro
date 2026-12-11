/**
 * Weekly volume landmarks (MEV / MAV / MRV) from completed working sets.
 * Counts sets over a rolling 7-day window, grouped by target muscle.
 */

import {
  attributedRegionWeights,
  muscleHeatWindow,
  TRACKED_MUSCLES,
  type HeatmapSet,
  type MuscleContribution,
  type TrackedMuscleId,
} from "./muscle-heat.ts";

const WORKING_KINDS = new Set(["working", "dropset", "backoff", "amrap"]);

/** Default weekly set landmarks applied to every major muscle. */
export const DEFAULT_VOLUME_THRESHOLDS = {
  mev: 8,
  mav: 16,
  mrv: 22,
} as const;

export type VolumeThresholds = {
  mev: number;
  mav: number;
  mrv: number;
};

/** Preferences key stored on profiles.preferences. */
export const VOLUME_LANDMARKS_PREFERENCE_KEY = "volumeLandmarks";

export type VolumeLandmarksPreference = {
  defaults?: Partial<VolumeThresholds>;
  byMuscle?: Partial<Record<TrackedMuscleId, Partial<VolumeThresholds>>>;
};

export type LandmarkZone = "under" | "productive" | "high" | "overreach";

export interface MuscleVolumeLandmark {
  id: TrackedMuscleId;
  label: string;
  /** Working sets in the current rolling 7-day window. */
  sets: number;
  /** Working sets in the prior rolling 7-day window. */
  priorSets: number;
  thresholds: VolumeThresholds;
  zone: LandmarkZone;
  /** 0–1 fill along 0→MRV (+ headroom past MRV). */
  progress: number;
  /** Fraction of the bar that sits past MRV (accent tip). */
  overreachTip: number;
  aboveMrv: boolean;
  priorAboveMrv: boolean;
}

export interface WeeklyVolumeLandmarks {
  start: string;
  end: string;
  priorStart: string;
  priorEnd: string;
  muscles: MuscleVolumeLandmark[];
  /** Three or more muscles above MRV for two consecutive weeks. */
  deloadDue: boolean;
  overreachCount: number;
}

export interface LandmarkSetSample {
  performedOn: string;
  setKind: string;
  /** Target muscles from master_exercises.primary_muscles. */
  muscles: readonly string[];
  /** Custom-exercise percentages. When set, each muscle receives that fraction of the set. */
  contributions?: readonly MuscleContribution[];
  exerciseId?: number;
}

/**
 * Resolve per-muscle thresholds from profiles.preferences.volumeLandmarks.
 */
export function resolveVolumeThresholds(
  preferences: unknown,
  muscleId: TrackedMuscleId,
): VolumeThresholds {
  const stored = readVolumeLandmarksPreference(preferences);
  const defaults = normalizeThresholds({
    ...DEFAULT_VOLUME_THRESHOLDS,
    ...stored.defaults,
  });
  const override = stored.byMuscle?.[muscleId];
  if (!override) return defaults;
  return normalizeThresholds({ ...defaults, ...override });
}

export function readVolumeLandmarksPreference(preferences: unknown): VolumeLandmarksPreference {
  const root = preferenceObject(preferences);
  const raw = root[VOLUME_LANDMARKS_PREFERENCE_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const record = raw as Record<string, unknown>;
  const defaults = asPartialThresholds(record.defaults);
  const byMuscleRaw =
    record.byMuscle && typeof record.byMuscle === "object" && !Array.isArray(record.byMuscle)
      ? (record.byMuscle as Record<string, unknown>)
      : {};
  const byMuscle: VolumeLandmarksPreference["byMuscle"] = {};
  for (const muscle of TRACKED_MUSCLES) {
    const partial = asPartialThresholds(byMuscleRaw[muscle.id]);
    if (partial) byMuscle[muscle.id] = partial;
  }
  return {
    ...(defaults ? { defaults } : {}),
    ...(Object.keys(byMuscle).length > 0 ? { byMuscle } : {}),
  };
}

/**
 * Merge customizable landmarks into profiles.preferences without dropping other keys.
 */
export function volumeLandmarksProfileWrite(
  existingPreferences: unknown,
  patch: VolumeLandmarksPreference,
): Record<string, unknown> {
  const preferences = preferenceObject(existingPreferences);
  const current = readVolumeLandmarksPreference(preferences);
  const next: VolumeLandmarksPreference = {
    defaults: {
      ...DEFAULT_VOLUME_THRESHOLDS,
      ...current.defaults,
      ...patch.defaults,
    },
    byMuscle: { ...current.byMuscle },
  };
  if (patch.byMuscle) {
    for (const [id, thresholds] of Object.entries(patch.byMuscle) as [
      TrackedMuscleId,
      Partial<VolumeThresholds> | undefined,
    ][]) {
      if (!thresholds) continue;
      next.byMuscle![id] = { ...next.byMuscle?.[id], ...thresholds };
    }
  }
  preferences[VOLUME_LANDMARKS_PREFERENCE_KEY] = next;
  return preferences;
}

/**
 * Count completed working sets in the rolling 7-day window and the prior week,
 * grouped by target muscle, then score against MEV / MAV / MRV landmarks.
 */
export function weeklyVolumeLandmarks(
  sets: readonly LandmarkSetSample[],
  today: Date,
  preferences: unknown = {},
): WeeklyVolumeLandmarks {
  const current = muscleHeatWindow(today);
  const priorEnd = addDays(parseISODate(current.start)!, -1);
  const prior = {
    start: formatISODate(addDays(priorEnd, -6)),
    end: formatISODate(priorEnd),
  };

  const currentCounts = countWorkingSets(sets, current.start, current.end);
  const priorCounts = countWorkingSets(sets, prior.start, prior.end);

  const muscles: MuscleVolumeLandmark[] = TRACKED_MUSCLES.map((muscle) => {
    const thresholds = resolveVolumeThresholds(preferences, muscle.id);
    const setCount = currentCounts.get(muscle.id) ?? 0;
    const priorSets = priorCounts.get(muscle.id) ?? 0;
    const aboveMrv = setCount > thresholds.mrv;
    const priorAboveMrv = priorSets > thresholds.mrv;
    const scale = thresholds.mrv * 1.25;
    const progress = scale > 0 ? Math.min(1, setCount / scale) : 0;
    const overreachTip =
      aboveMrv && scale > 0 ? Math.min(1, Math.max(0, (setCount - thresholds.mrv) / scale)) : 0;

    return {
      id: muscle.id,
      label: muscle.label,
      sets: setCount,
      priorSets,
      thresholds,
      zone: landmarkZone(setCount, thresholds),
      progress,
      overreachTip,
      aboveMrv,
      priorAboveMrv,
    };
  });

  const consecutiveOverreach = muscles.filter((muscle) => muscle.aboveMrv && muscle.priorAboveMrv);
  const overreachCount = consecutiveOverreach.length;

  return {
    start: current.start,
    end: current.end,
    priorStart: prior.start,
    priorEnd: prior.end,
    muscles,
    deloadDue: overreachCount >= 3,
    overreachCount,
  };
}

export function landmarkZone(sets: number, thresholds: VolumeThresholds): LandmarkZone {
  if (sets > thresholds.mrv) return "overreach";
  if (sets > thresholds.mav) return "high";
  if (sets >= thresholds.mev) return "productive";
  return "under";
}

/** Segment stops as fractions of the bar (0 → MRV×1.25). */
export function landmarkBarSegments(thresholds: VolumeThresholds): {
  mev: number;
  mav: number;
  mrv: number;
} {
  const scale = Math.max(thresholds.mrv * 1.25, 1);
  return {
    mev: thresholds.mev / scale,
    mav: thresholds.mav / scale,
    mrv: thresholds.mrv / scale,
  };
}

export function toLandmarkSets(sets: readonly HeatmapSet[]): LandmarkSetSample[] {
  return sets.map((set) => ({
    performedOn: set.performedOn,
    setKind: set.setKind,
    muscles: set.muscles,
    contributions: set.contributions,
    exerciseId: set.exerciseId,
  }));
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function countWorkingSets(
  sets: readonly LandmarkSetSample[],
  start: string,
  end: string,
): Map<TrackedMuscleId, number> {
  const totals = new Map<TrackedMuscleId, number>();
  for (const muscle of TRACKED_MUSCLES) totals.set(muscle.id, 0);

  for (const set of sets) {
    if (!WORKING_KINDS.has(set.setKind)) continue;
    const performedOn = parseISODate(set.performedOn);
    if (!performedOn) continue;
    const date = formatISODate(performedOn);
    if (date < start || date > end) continue;
    for (const [region, fraction] of attributedRegionWeights(set)) {
      totals.set(region, round2((totals.get(region) ?? 0) + fraction));
    }
  }
  return totals;
}

function normalizeThresholds(value: VolumeThresholds): VolumeThresholds {
  const mev = positiveInt(value.mev, DEFAULT_VOLUME_THRESHOLDS.mev);
  const mav = Math.max(positiveInt(value.mav, DEFAULT_VOLUME_THRESHOLDS.mav), mev);
  const mrv = Math.max(positiveInt(value.mrv, DEFAULT_VOLUME_THRESHOLDS.mrv), mav);
  return { mev, mav, mrv };
}

function asPartialThresholds(value: unknown): Partial<VolumeThresholds> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const next: Partial<VolumeThresholds> = {};
  if (typeof record.mev === "number" && Number.isFinite(record.mev)) next.mev = record.mev;
  if (typeof record.mav === "number" && Number.isFinite(record.mav)) next.mav = record.mav;
  if (typeof record.mrv === "number" && Number.isFinite(record.mrv)) next.mrv = record.mrv;
  return Object.keys(next).length > 0 ? next : undefined;
}

function positiveInt(value: number, fallback: number): number {
  if (!Number.isFinite(value) || value < 0) return fallback;
  return Math.round(value);
}

function preferenceObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function parseISODate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match?.[1] || !match[2] || !match[3]) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

function formatISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
