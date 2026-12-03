/**
 * Daily protocol score for the consistency matrix.
 * The score is the sum of four 0/1 checks. Nothing is weighted.
 */

import { DEFAULT_MACRO_TARGETS } from "./daily-macros.ts";

export const CONSISTENCY_COLUMNS = 52;
export const CONSISTENCY_ROWS = 7;
export const CONSISTENCY_CELL_PX = 11;
export const CONSISTENCY_CELL_RX = 2;
export const CONSISTENCY_GAP_PX = 3;

/** Inclusive lookback passed to Supabase: today and the 364 days before it. */
export const CONSISTENCY_QUERY_DAYS = 365;

export const CONSISTENCY_WEEKDAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""] as const;

export const CONSISTENCY_SCORE_FILL = {
  0: "#0A0A0A",
  1: "#27272A",
  2: "#52525B",
  3: "#A1A1AA",
  4: "var(--accent)",
} as const;

export const CONSISTENCY_SCORE_ZERO_STROKE = "#18181B";

export type AdherenceScore = 0 | 1 | 2 | 3 | 4;

export interface AdherenceInput {
  calories: number;
  calorieTarget: number;
  protein: number;
  proteinTarget: number;
  mealsLogged: boolean;
  stackComplete: boolean;
  workoutLogged: boolean;
}

export interface ConsistencyMealRow {
  eatenOn: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface ConsistencySupplementRow {
  takenOn: string;
  supplementId: number;
  taken: boolean;
}

export interface ConsistencyWorkoutRow {
  performedOn: string;
  tonnageKg: number;
}

export interface ConsistencyLogs {
  calorieTarget: number;
  proteinTarget: number;
  requiredSupplementIds: readonly number[];
  meals: readonly ConsistencyMealRow[];
  supplements: readonly ConsistencySupplementRow[];
  workouts: readonly ConsistencyWorkoutRow[];
}

export interface ConsistencyDay {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  calorieTarget: number;
  proteinTarget: number;
  mealsLogged: boolean;
  stackComplete: boolean;
  workoutLogged: boolean;
  tonnageKg: number;
  score: AdherenceScore;
}

export interface ConsistencyCellPaint {
  fill: string;
  stroke: string;
  strokeWidth: number;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/**
 * 1 point when logged calories sit inside ±10% of the calorie target,
 * 1 when protein meets the target, 1 when the supplement stack is complete,
 * and 1 when a workout was logged.
 */
export function adherenceScore(input: AdherenceInput): AdherenceScore {
  const calories = caloriePoint(input.mealsLogged, input.calories, input.calorieTarget);
  const protein = proteinPoint(input.protein, input.proteinTarget);
  const stack = input.stackComplete ? 1 : 0;
  const workout = input.workoutLogged ? 1 : 0;
  return (calories + protein + stack + workout) as AdherenceScore;
}

export function consistencyCellPaint(score: AdherenceScore): ConsistencyCellPaint {
  if (score === 0) {
    return {
      fill: CONSISTENCY_SCORE_FILL[0],
      stroke: CONSISTENCY_SCORE_ZERO_STROKE,
      strokeWidth: 1,
    };
  }
  return {
    fill: CONSISTENCY_SCORE_FILL[score],
    stroke: "none",
    strokeWidth: 0,
  };
}

export function consistencyGridSize(): {
  cell: number;
  gap: number;
  rx: number;
  step: number;
  width: number;
  height: number;
} {
  const cell = CONSISTENCY_CELL_PX;
  const gap = CONSISTENCY_GAP_PX;
  return {
    cell,
    gap,
    rx: CONSISTENCY_CELL_RX,
    step: cell + gap,
    width: CONSISTENCY_COLUMNS * cell + (CONSISTENCY_COLUMNS - 1) * gap,
    height: CONSISTENCY_ROWS * cell + (CONSISTENCY_ROWS - 1) * gap,
  };
}

/**
 * 52 Monday-start week columns ending on `today`.
 * The current week stops at today, so later rows in the last column are omitted.
 */
export function consistencyColumns(today = new Date()): string[][] {
  const end = startOfDay(today);
  const gridStart = addDays(mondayOnOrBefore(end), -7 * (CONSISTENCY_COLUMNS - 1));
  const columns: string[][] = [];

  for (let column = 0; column < CONSISTENCY_COLUMNS; column += 1) {
    const days: string[] = [];
    for (let row = 0; row < CONSISTENCY_ROWS; row += 1) {
      const date = addDays(gridStart, column * CONSISTENCY_ROWS + row);
      if (date.getTime() > end.getTime()) break;
      days.push(formatISODate(date));
    }
    columns.push(days);
  }

  return columns;
}

/** Past 365 calendar days, inclusive of `today`. */
export function consistencyQueryRange(today = new Date()): { start: string; end: string } {
  const end = startOfDay(today);
  return {
    start: formatISODate(addDays(end, -(CONSISTENCY_QUERY_DAYS - 1))),
    end: formatISODate(end),
  };
}

export function consistencyMonthLabels(columns: readonly (readonly string[])[]): (string | null)[] {
  let previous = -1;
  return columns.map((days) => {
    const iso = days[0];
    if (!iso) return null;
    const month = Number(iso.slice(5, 7)) - 1;
    if (!Number.isInteger(month) || month < 0 || month > 11 || month === previous) return null;
    previous = month;
    return MONTHS[month] ?? null;
  });
}

export function readMacroTargets(preferences: unknown): { calories: number; protein: number } {
  const onboarding = nestedRecord(preferences, "onboarding");
  return {
    calories: positiveNumber(onboarding?.targetCalories, DEFAULT_MACRO_TARGETS.calories),
    protein: positiveNumber(onboarding?.protein, DEFAULT_MACRO_TARGETS.protein),
  };
}

export function buildConsistencyDays(
  dates: readonly string[],
  logs: ConsistencyLogs,
): ConsistencyDay[] {
  const calorieTarget = finiteNumber(logs.calorieTarget);
  const proteinTarget = finiteNumber(logs.proteinTarget);
  const required = [...new Set(logs.requiredSupplementIds)];

  const meals = new Map<string, { count: number; calories: number; protein: number; carbs: number; fat: number }>();
  for (const row of logs.meals) {
    const current = meals.get(row.eatenOn) ?? { count: 0, calories: 0, protein: 0, carbs: 0, fat: 0 };
    current.count += 1;
    current.calories += finiteNumber(row.calories);
    current.protein += finiteNumber(row.protein);
    current.carbs += finiteNumber(row.carbs);
    current.fat += finiteNumber(row.fat);
    meals.set(row.eatenOn, current);
  }

  const taken = new Map<string, Set<number>>();
  for (const row of logs.supplements) {
    if (row.taken !== true) continue;
    const set = taken.get(row.takenOn) ?? new Set<number>();
    set.add(row.supplementId);
    taken.set(row.takenOn, set);
  }

  const workouts = new Map<string, number>();
  const trained = new Set<string>();
  for (const row of logs.workouts) {
    trained.add(row.performedOn);
    workouts.set(row.performedOn, (workouts.get(row.performedOn) ?? 0) + finiteNumber(row.tonnageKg));
  }

  return dates.map((date) => {
    const meal = meals.get(date);
    const facts = {
      date,
      calories: meal?.calories ?? 0,
      protein: meal?.protein ?? 0,
      carbs: meal?.carbs ?? 0,
      fat: meal?.fat ?? 0,
      calorieTarget,
      proteinTarget,
      mealsLogged: (meal?.count ?? 0) > 0,
      stackComplete: stackComplete(required, taken.get(date)),
      workoutLogged: trained.has(date),
      tonnageKg: workouts.get(date) ?? 0,
    };
    return { ...facts, score: adherenceScore(facts) };
  });
}

function caloriePoint(mealsLogged: boolean, calories: number, target: number): 0 | 1 {
  const consumed = finiteNumber(calories);
  const goal = finiteNumber(target);
  if (!mealsLogged || goal <= 0) return 0;
  return Math.abs(consumed - goal) * 10 <= goal ? 1 : 0;
}

function proteinPoint(protein: number, target: number): 0 | 1 {
  const consumed = finiteNumber(protein);
  const goal = finiteNumber(target);
  if (goal <= 0) return 0;
  return consumed >= goal ? 1 : 0;
}

function stackComplete(requiredIds: readonly number[], takenIds: ReadonlySet<number> | undefined): boolean {
  if (requiredIds.length === 0 || !takenIds) return false;
  let hits = 0;
  for (const id of requiredIds) {
    if (takenIds.has(id)) hits += 1;
  }
  return hits === requiredIds.length;
}

function positiveNumber(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function nestedRecord(value: unknown, key: string): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const child = (value as Record<string, unknown>)[key];
  if (!child || typeof child !== "object" || Array.isArray(child)) return null;
  return child as Record<string, unknown>;
}

function finiteNumber(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function mondayOnOrBefore(date: Date): Date {
  const weekday = (date.getDay() + 6) % 7;
  return addDays(date, -weekday);
}

function formatISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
