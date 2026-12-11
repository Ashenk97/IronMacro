export const WEEK_COUNT = 12;
export const ROLLING_WEEKS = 4;

const WORKING_KINDS = new Set(["working", "dropset", "backoff", "amrap"]);

export interface VolumeSet {
  /** Session date, YYYY-MM-DD in the user's calendar. */
  performedOn: string;
  weightKg: number;
  reps: number;
  setKind: string;
  muscles: readonly string[];
  contributions?: readonly { muscle: string; percent: number }[];
  exerciseId?: number;
  exerciseName?: string;
}

export interface VolumeWeek {
  weekStart: string;
  label: string;
  /** Each working set counted once: reps × weight. */
  total: number;
  /** Full set volume attributed to every primary muscle. */
  byMuscle: Record<string, number>;
}

export interface MuscleTotal {
  name: string;
  total: number;
}

export interface ChartPoint {
  weekStart: string;
  label: string;
  volume: number;
  average: number | null;
}

export interface WeekChange {
  difference: number;
  percent: number | null;
}

export function weeklyVolume(
  sets: readonly VolumeSet[],
  today: Date,
  weekCount: number = WEEK_COUNT,
): VolumeWeek[] {
  const weeks = weekBuckets(today, weekCount);
  const totals = new Map<string, { total: number; byMuscle: Map<string, number> }>();
  for (const week of weeks) totals.set(week.weekStart, { total: 0, byMuscle: new Map() });

  for (const set of sets) {
    if (!WORKING_KINDS.has(set.setKind)) continue;
    const volume = setVolume(set.weightKg, set.reps);
    if (volume <= 0) continue;
    const weekStart = mondayOf(set.performedOn);
    const bucket = weekStart ? totals.get(weekStart) : undefined;
    if (!bucket) continue;
    bucket.total = round(bucket.total + volume);
    const muscles = normalizeMuscles(set.muscles);
    for (const muscle of muscles) {
      bucket.byMuscle.set(muscle, round((bucket.byMuscle.get(muscle) ?? 0) + volume));
    }
  }

  return weeks.map((week) => {
    const bucket = totals.get(week.weekStart);
    return {
      weekStart: week.weekStart,
      label: week.label,
      total: bucket?.total ?? 0,
      byMuscle: Object.fromEntries(bucket?.byMuscle ?? []),
    };
  });
}

export function muscleTotals(weeks: readonly VolumeWeek[]): MuscleTotal[] {
  const totals = new Map<string, number>();
  for (const week of weeks) {
    for (const [muscle, volume] of Object.entries(week.byMuscle)) {
      totals.set(muscle, round((totals.get(muscle) ?? 0) + volume));
    }
  }
  return [...totals.entries()]
    .map(([name, total]) => ({ name, total }))
    .sort((left, right) => right.total - left.total || left.name.localeCompare(right.name));
}

export function toChartSeries(weeks: readonly VolumeWeek[], muscle: string | null): ChartPoint[] {
  const volumes = weeks.map((week) => (muscle ? (week.byMuscle[muscle] ?? 0) : week.total));
  const averages = rollingAverage(volumes, ROLLING_WEEKS);
  return weeks.map((week, index) => ({
    weekStart: week.weekStart,
    label: week.label,
    volume: volumes[index] ?? 0,
    average: averages[index] ?? null,
  }));
}

/** Four-week mean. Earlier weeks stay empty so the trendline is a full window. */
export function rollingAverage(values: readonly number[], window: number): (number | null)[] {
  return values.map((_, index) => {
    if (index + 1 < window) return null;
    const slice = values.slice(index + 1 - window, index + 1);
    const sum = slice.reduce((total, value) => total + value, 0);
    return round(sum / window);
  });
}

export function weekChange(current: number, previous: number): WeekChange {
  const difference = round(current - previous);
  if (previous <= 0) return { difference, percent: null };
  return { difference, percent: round((difference / previous) * 100) };
}

export function overloadComparison(points: readonly ChartPoint[]): {
  latest: number;
  prior: number;
  difference: number;
} | null {
  const latest = points.at(-1)?.average;
  const prior = points.at(-1 - ROLLING_WEEKS)?.average;
  if (latest == null || prior == null) return null;
  return { latest, prior, difference: round(latest - prior) };
}

export function volumeWindow(today: Date, weekCount: number = WEEK_COUNT): { start: string; end: string } {
  const weeks = weekBuckets(today, weekCount);
  const start = weeks[0]?.weekStart ?? formatISODate(startOfMonday(today));
  const last = weeks.at(-1)?.weekStart ?? start;
  const lastDate = parseISODate(last) ?? startOfMonday(today);
  return { start, end: formatISODate(addDays(lastDate, 6)) };
}

/** One logged set is one set, so volume is reps × weight. */
export function setVolume(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) return 0;
  return round(weightKg * reps);
}

export function muscleLabel(muscle: string): string {
  return muscle.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function weekBuckets(today: Date, weekCount: number = WEEK_COUNT): { weekStart: string; label: string }[] {
  const count = Math.max(1, Math.floor(weekCount));
  const current = startOfMonday(today);
  const first = addDays(current, -7 * (count - 1));
  return Array.from({ length: count }, (_, index) => {
    const start = addDays(first, index * 7);
    return { weekStart: formatISODate(start), label: formatWeekLabel(start) };
  });
}

function mondayOf(isoDate: string): string | null {
  const date = parseISODate(isoDate);
  if (!date) return null;
  return formatISODate(startOfMonday(date));
}

function startOfMonday(date: Date): Date {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = local.getDay() === 0 ? 6 : local.getDay() - 1;
  return addDays(local, -offset);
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

function formatWeekLabel(date: Date): string {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(date);
}

function normalizeMuscles(muscles: readonly string[]): string[] {
  const names = new Set<string>();
  for (const muscle of muscles) {
    const name = muscle.trim().toLowerCase();
    if (name) names.add(name);
  }
  return [...names];
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
