/**
 * Deterministic personal-record detection for workout_sets.
 * A new set is a PR only when it strictly beats every historical sample.
 */

export const PR_TYPES = ["weight", "reps", "volume", "e1rm"] as const;

export type PrType = (typeof PR_TYPES)[number];

/** Display priority when one set hits multiple categories. */
export const PR_TYPE_PRIORITY: readonly PrType[] = ["weight", "e1rm", "volume", "reps"];

export interface PrSetSample {
  weightKg: number;
  reps: number;
}

export interface PersonalRecordResult {
  isPr: boolean;
  /** Primary tag stored on workout_sets.pr_type. */
  prType: PrType | null;
  /** Every category that was beaten. */
  prTypes: PrType[];
  /** Ultra-minimal badge copy, e.g. "PR · WEIGHT" or "PR · 12 REPS". */
  badge: string | null;
  estimatedOneRepMax: number;
}

/**
 * Epley estimated 1RM. One-rep sets use the load as-is.
 * Reps above 1 use weight × (1 + reps / 30).
 */
export function estimatedOneRepMax(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return round(weightKg, 2);
  return round(weightKg * (1 + reps / 30), 2);
}

/**
 * Brzycki estimated 1RM: weight × 36 / (37 − reps).
 * The denominator is zero at 37 reps, so that boundary and anything past it is 0.
 */
export function brzyckiOneRepMax(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps < 1 || reps >= 37) return 0;
  if (reps === 1) return round(weightKg, 2);
  return round((weightKg * 36) / (37 - reps), 2);
}

export function setVolume(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg < 0 || reps < 0) return 0;
  return round(weightKg * reps, 2);
}

/**
 * Evaluate All-Time Weight, Rep-at-weight, Set Volume, and Estimated 1RM PRs
 * against prior sets for the same exercise.
 */
export function detectPersonalRecords(
  candidate: PrSetSample,
  history: readonly PrSetSample[],
): PersonalRecordResult {
  const weightKg = Number(candidate.weightKg);
  const reps = Number(candidate.reps);
  const e1rm = estimatedOneRepMax(weightKg, reps);
  const volume = setVolume(weightKg, reps);

  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg < 0 || reps <= 0) {
    return { isPr: false, prType: null, prTypes: [], badge: null, estimatedOneRepMax: e1rm };
  }

  const prior = history.filter(
    (sample) =>
      Number.isFinite(sample.weightKg) &&
      Number.isFinite(sample.reps) &&
      sample.weightKg >= 0 &&
      sample.reps > 0,
  );

  const prTypes: PrType[] = [];

  const bestWeight = maxOf(prior, (sample) => sample.weightKg);
  if (weightKg > bestWeight) prTypes.push("weight");

  const bestRepsAtWeight = maxOf(
    prior.filter((sample) => nearlyEqual(sample.weightKg, weightKg)),
    (sample) => sample.reps,
  );
  if (reps > bestRepsAtWeight) prTypes.push("reps");

  const bestVolume = maxOf(prior, (sample) => setVolume(sample.weightKg, sample.reps));
  if (volume > bestVolume) prTypes.push("volume");

  const bestE1rm = maxOf(prior, (sample) => estimatedOneRepMax(sample.weightKg, sample.reps));
  if (e1rm > bestE1rm) prTypes.push("e1rm");

  const ordered = PR_TYPE_PRIORITY.filter((type) => prTypes.includes(type));
  const prType = ordered[0] ?? null;

  return {
    isPr: prType != null,
    prType,
    prTypes: ordered,
    badge: prType == null ? null : formatPrBadge(prType, reps),
    estimatedOneRepMax: e1rm,
  };
}

export function formatPrBadge(prType: PrType, reps: number): string {
  switch (prType) {
    case "weight":
      return "PR · WEIGHT";
    case "reps":
      return `PR · ${Math.round(reps)} REPS`;
    case "volume":
      return "PR · VOLUME";
    case "e1rm":
      return "PR · 1RM";
  }
}

function maxOf(samples: readonly PrSetSample[], read: (sample: PrSetSample) => number): number {
  let best = Number.NEGATIVE_INFINITY;
  for (const sample of samples) {
    const value = read(sample);
    if (value > best) best = value;
  }
  return Number.isFinite(best) ? best : 0;
}

function nearlyEqual(left: number, right: number): boolean {
  return Math.abs(left - right) < 1e-6;
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
