/**
 * Past-7-day working volume painted onto the muscular figure.
 * Target muscles are the strings stored on master_exercises.primary_muscles.
 */

const WORKING_KINDS = new Set(["working", "dropset", "backoff", "amrap"]);

export const HEAT_IDLE = "#e7e5e4";
export const HEAT_LOW_COLOR = "rgb(255, 244, 140)";
export const HEAT_HIGH_COLOR = "rgb(127, 29, 29)";

const HEAT_LOW = { r: 255, g: 244, b: 140 };
const HEAT_HIGH = { r: 127, g: 29, b: 29 };

export const TRACKED_MUSCLES = [
  { id: "chest", label: "Chest" },
  { id: "obliques", label: "Obliques" },
  { id: "abs", label: "Abs" },
  { id: "biceps", label: "Biceps" },
  { id: "triceps", label: "Triceps" },
  { id: "trapezius", label: "Trapezius" },
  { id: "deltoids", label: "Deltoids" },
  { id: "forearm", label: "Forearms" },
  { id: "upper-back", label: "Upper back" },
  { id: "lower-back", label: "Lower back" },
  { id: "adductors", label: "Adductors" },
  { id: "quadriceps", label: "Quadriceps" },
  { id: "tibialis", label: "Tibialis" },
  { id: "calves", label: "Calves" },
  { id: "gluteal", label: "Glutes" },
  { id: "hamstring", label: "Hamstrings" },
] as const;

export type TrackedMuscleId = (typeof TRACKED_MUSCLES)[number]["id"];

const TRACKED_IDS = new Set<string>(TRACKED_MUSCLES.map((muscle) => muscle.id));

/** Catalog target-muscle strings, lowercased, mapped onto figure region ids. */
const REGION_ALIASES: Record<string, readonly TrackedMuscleId[]> = {
  chest: ["chest"],
  pectorals: ["chest"],
  "pectoralis major": ["chest"],
  obliques: ["obliques"],
  oblique: ["obliques"],
  abs: ["abs"],
  abdominals: ["abs"],
  core: ["abs", "obliques"],
  biceps: ["biceps"],
  brachialis: ["biceps"],
  triceps: ["triceps"],
  forearms: ["forearm"],
  forearm: ["forearm"],
  delts: ["deltoids"],
  deltoids: ["deltoids"],
  shoulders: ["deltoids"],
  "rear delts": ["deltoids"],
  "front delts": ["deltoids"],
  "side delts": ["deltoids"],
  "front deltoids": ["deltoids"],
  "side deltoids": ["deltoids"],
  "upper chest": ["chest"],
  "mid chest": ["chest"],
  "lower chest": ["chest"],
  traps: ["trapezius"],
  trapezius: ["trapezius"],
  lats: ["upper-back"],
  "latissimus dorsi": ["upper-back"],
  "upper back": ["upper-back"],
  rhomboids: ["upper-back"],
  back: ["upper-back", "trapezius", "lower-back"],
  "erector spinae": ["lower-back"],
  "lower back": ["lower-back"],
  adductors: ["adductors"],
  abductors: ["gluteal"],
  quads: ["quadriceps"],
  quadriceps: ["quadriceps"],
  tibialis: ["tibialis"],
  "tibialis anterior": ["tibialis"],
  shins: ["tibialis"],
  calves: ["calves"],
  calf: ["calves"],
  glutes: ["gluteal"],
  "gluteus maximus": ["gluteal"],
  hamstrings: ["hamstring"],
  hamstring: ["hamstring"],
  legs: ["quadriceps", "hamstring", "gluteal", "calves", "adductors"],
};

export interface MuscleContribution {
  /** Custom-muscle id or a catalog muscle name. */
  muscle: string;
  /** Share of this set, 0–100. */
  percent: number;
}

export interface HeatmapSet {
  /** Session date, YYYY-MM-DD. */
  performedOn: string;
  weightKg: number;
  reps: number;
  setKind: string;
  /** Target muscles from master_exercises.primary_muscles. */
  muscles: readonly string[];
  /**
   * When present, the set's volume and set-count are split by these
   * percentages instead of giving full credit to every muscle.
   */
  contributions?: readonly MuscleContribution[];
  exerciseId?: number;
  exerciseName?: string;
}

export interface MuscleHeatRegion {
  id: TrackedMuscleId;
  label: string;
  volume: number;
  /** CSS fill sampled from light yellow (low) to deep red (maximum). */
  fill: string;
}

export interface WeeklyMuscleHeat {
  start: string;
  end: string;
  /** Each working set counted once. */
  total: number;
  max: number;
  regions: MuscleHeatRegion[];
}

export function muscleHeatWindow(today: Date): { start: string; end: string } {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return { start: formatISODate(addDays(end, -6)), end: formatISODate(end) };
}

/** Inclusive rolling window of `dayCount` calendar days ending today. */
export function rollingMuscleWindow(today: Date, dayCount: number): { start: string; end: string } {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.max(1, Math.floor(dayCount));
  return { start: formatISODate(addDays(end, -(days - 1))), end: formatISODate(end) };
}

export function heatFill(volume: number, max: number): string {
  if (!(volume > 0) || !(max > 0)) return HEAT_IDLE;
  const scale = Math.min(1, volume / max);
  const channel = (from: number, to: number) => Math.round(from + (to - from) * scale);
  return `rgb(${channel(HEAT_LOW.r, HEAT_HIGH.r)}, ${channel(HEAT_LOW.g, HEAT_HIGH.g)}, ${channel(HEAT_LOW.b, HEAT_HIGH.b)})`;
}

/**
 * Total weekly volume for the past 7 days, including today.
 * Warmups are excluded. Volume is weight × reps. A set counts once in the
 * headline total and in full on every matching target muscle.
 */
export function weeklyMuscleVolume(sets: readonly HeatmapSet[], today: Date): WeeklyMuscleHeat {
  const { start, end } = muscleHeatWindow(today);
  return muscleVolumeInWindow(sets, start, end);
}

/**
 * Working tonnage (weight × reps) attributed to each tracked muscle inside
 * an inclusive date window. Pass start=null for an unbounded past.
 */
export function muscleVolumeInWindow(
  sets: readonly HeatmapSet[],
  start: string | null,
  end: string,
): WeeklyMuscleHeat {
  const totals = new Map<TrackedMuscleId, number>();
  for (const muscle of TRACKED_MUSCLES) totals.set(muscle.id, 0);

  let total = 0;
  for (const set of sets) {
    if (!WORKING_KINDS.has(set.setKind)) continue;
    const performedOn = parseISODate(set.performedOn);
    if (!performedOn) continue;
    const date = formatISODate(performedOn);
    if ((start != null && date < start) || date > end) continue;
    const volume = setVolume(set.weightKg, set.reps);
    if (volume <= 0) continue;
    total = round(total + volume);
    for (const [region, fraction] of attributedRegionWeights(set)) {
      totals.set(region, round((totals.get(region) ?? 0) + volume * fraction));
    }
  }

  const max = Math.max(0, ...totals.values());
  return {
    start: start ?? end,
    end,
    total,
    max,
    regions: TRACKED_MUSCLES.map((muscle) => {
      const volume = totals.get(muscle.id) ?? 0;
      return { id: muscle.id, label: muscle.label, volume, fill: heatFill(volume, max) };
    }),
  };
}

export interface LocalHeatmapSet {
  performedOn: string;
  weightKg: number;
  reps: number;
  remoteId: number | null;
  muscles: readonly string[];
  contributions?: readonly MuscleContribution[];
  exerciseId?: number;
  exerciseName?: string;
}

/**
 * Account workouts come from workout_logs. Sets still only on this device
 * (no remote id) are added as well. When the account query did not run,
 * every on-device set is used and the remote list is ignored.
 */
export function combineHeatmapSets(
  local: readonly LocalHeatmapSet[],
  remote: readonly HeatmapSet[],
  remoteLoaded: boolean,
): HeatmapSet[] {
  const device = (remoteLoaded ? local.filter((set) => set.remoteId == null) : local).map((set) => ({
    performedOn: set.performedOn,
    weightKg: set.weightKg,
    reps: set.reps,
    setKind: "working",
    muscles: set.muscles,
    contributions: set.contributions,
    exerciseId: set.exerciseId,
    exerciseName: set.exerciseName,
  }));
  return remoteLoaded ? [...remote, ...device] : device;
}

export function regionHeat(heat: WeeklyMuscleHeat, id: string): MuscleHeatRegion | null {
  if (!TRACKED_IDS.has(id)) return null;
  return heat.regions.find((region) => region.id === id) ?? null;
}

/**
 * Fraction of a set credited to each figure region.
 * Catalog muscles get full credit on every match. Custom contributions split the set.
 */
export function attributedRegionWeights(set: {
  muscles: readonly string[];
  contributions?: readonly MuscleContribution[] | null;
}): Map<TrackedMuscleId, number> {
  const weights = new Map<TrackedMuscleId, number>();
  if (set.contributions && set.contributions.length > 0) {
    for (const share of set.contributions) {
      const fraction = share.percent / 100;
      if (!(fraction > 0)) continue;
      for (const region of regionsForShare(share.muscle)) {
        weights.set(region, (weights.get(region) ?? 0) + fraction);
      }
    }
    return weights;
  }
  for (const region of trackedRegionsFor(set.muscles)) weights.set(region, 1);
  return weights;
}

export function setTouchesMuscle(
  set: { muscles: readonly string[]; contributions?: readonly MuscleContribution[] | null },
  muscle: TrackedMuscleId,
): boolean {
  return (attributedRegionWeights(set).get(muscle) ?? 0) > 0;
}

/** Map catalog primary_muscles strings onto tracked figure region ids. */
export function trackedRegionsFor(muscles: readonly string[]): TrackedMuscleId[] {
  const regions = new Set<TrackedMuscleId>();
  for (const muscle of muscles) {
    const name = muscle.trim().toLowerCase();
    for (const region of REGION_ALIASES[name] ?? []) regions.add(region);
  }
  return [...regions];
}

function regionsForShare(muscle: string): TrackedMuscleId[] {
  const key = muscle.trim().toLowerCase();
  const custom = CUSTOM_REGION_BY_NAME[key];
  if (custom) return [custom];
  return trackedRegionsFor([muscle]);
}

/** Custom creator labels map onto one figure region so a percentage is not copied onto several. */
const CUSTOM_REGION_BY_NAME: Record<string, TrackedMuscleId> = {
  "upper-chest": "chest",
  "upper chest": "chest",
  "mid-chest": "chest",
  "mid chest": "chest",
  "lower-chest": "chest",
  "lower chest": "chest",
  chest: "chest",
  "front-delts": "deltoids",
  "front delts": "deltoids",
  "side-delts": "deltoids",
  "side delts": "deltoids",
  "rear-delts": "deltoids",
  "rear delts": "deltoids",
  traps: "trapezius",
  trapezius: "trapezius",
  lats: "upper-back",
  "upper-back": "upper-back",
  "upper back": "upper-back",
  rhomboids: "upper-back",
  "lower-back": "lower-back",
  "lower back": "lower-back",
  biceps: "biceps",
  triceps: "triceps",
  forearms: "forearm",
  forearm: "forearm",
  abs: "abs",
  obliques: "obliques",
  quads: "quadriceps",
  quadriceps: "quadriceps",
  hamstrings: "hamstring",
  hamstring: "hamstring",
  glutes: "gluteal",
  gluteal: "gluteal",
  adductors: "adductors",
  calves: "calves",
  tibialis: "tibialis",
};

function setVolume(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) return 0;
  return round(weightKg * reps);
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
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
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

function formatISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
