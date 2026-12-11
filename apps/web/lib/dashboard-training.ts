import {
  estimatedOneRepMax,
  horizonWindow,
  isSupabaseConfigured,
  missingCustomExerciseSets,
  practiceActorId,
  readCustomExercises,
  setTouchesMuscle,
  stampCustomExercises,
  type HeatmapSet,
  type PrType,
  type TimeHorizon,
  type TrackedMuscleId,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";
import type { VolumeSet } from "@/lib/weekly-volume";

export interface DashboardTrainingSet extends VolumeSet {
  id: number;
  exerciseId: number;
  exerciseName: string;
  isPr: boolean;
  prType: PrType | null;
  createdAt: string;
}

export interface MacroAverage {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  daysWithLogs: number;
}

export interface DashboardTrainingResult {
  sets: DashboardTrainingSet[];
  macros: MacroAverage;
  configured: boolean;
  signedIn: boolean;
  notice: string | null;
  start: string | null;
  end: string;
}

interface QueryError {
  message: string;
  name?: string;
}

interface QueryResult<T> {
  data: T | null;
  error: QueryError | null;
}

interface Filter<T> extends PromiseLike<QueryResult<T>> {
  eq(column: string, value: string | number | boolean): Filter<T>;
  gte(column: string, value: string): Filter<T>;
  lte(column: string, value: string): Filter<T>;
  in(column: string, values: readonly number[]): Filter<T>;
  order(column: string, options?: { ascending: boolean }): Filter<T>;
  range(from: number, to: number): PromiseLike<QueryResult<T>>;
  limit(count: number): PromiseLike<QueryResult<T>>;
}

interface TrainingTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "workout_logs"): { select(columns: string): Filter<LogRow[]> };
  from(table: "workout_sets"): { select(columns: string): Filter<SetRow[]> };
  from(table: "master_exercises"): { select(columns: string): Filter<ExerciseRow[]> };
  from(table: "meal_logs"): { select(columns: string): Filter<MealRow[]> };
  from(table: "profiles"): {
    select(columns: "preferences"): {
      eq(column: "id", value: string): {
        maybeSingle(): PromiseLike<QueryResult<{ preferences: unknown }>>;
      };
    };
  };
}

interface LogRow {
  id: number;
  performed_on: string;
}

interface SetRow {
  id: number;
  workout_log_id: number;
  master_exercise_id: number;
  set_kind: string;
  weight_kg: number | string;
  reps: number | string;
  is_pr: boolean | null;
  pr_type: string | null;
  created_at: string;
}

interface ExerciseRow {
  id: number;
  name: string;
  primary_muscles: string[] | null;
}

interface MealRow {
  eaten_on: string;
  calories_kcal: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fat_g: number | string;
}

const PAGE_SIZE = 1000;
const ID_CHUNK = 100;
const PR_TYPES = new Set(["weight", "reps", "volume", "e1rm"]);

export async function loadDashboardTraining(
  horizon: TimeHorizon,
  today = new Date(),
): Promise<DashboardTrainingResult> {
  const window = horizonWindow(horizon, today);
  const emptyMacros: MacroAverage = { calories: 0, protein: 0, carbs: 0, fat: 0, daysWithLogs: 0 };

  if (!configured()) {
    return {
      sets: [],
      macros: emptyMacros,
      configured: false,
      signedIn: false,
      notice: "Supabase is not configured.",
      start: window.start,
      end: window.end,
    };
  }

  try {
    const db = createClient() as unknown as TrainingTables;
    const userId = await currentUserId(db);
    if (!userId) {
      return {
        sets: [],
        macros: emptyMacros,
        configured: true,
        signedIn: false,
        notice: "Sign in to load training and macros for this horizon.",
        start: window.start,
        end: window.end,
      };
    }

    // Pull at least two weeks so volume landmarks can score consecutive MRV weeks.
    const landmarkFloor = shiftDays(window.end, -13);
    const setStart =
      window.start == null ? "2000-01-01" : window.start < landmarkFloor ? window.start : landmarkFloor;
    const macroStart = window.start ?? "2000-01-01";
    const [sets, macros, preferences] = await Promise.all([
      fetchSets(db, userId, setStart, window.end),
      fetchMacroAverage(db, userId, macroStart, window.end),
      loadTrainingPreferences(db, userId),
    ]);
    const custom = readCustomExercises(preferences);
    const stamped = stampCustomExercises(sets, custom);
    const withCustom = [
      ...stamped,
      ...missingCustomExerciseSets(stamped, custom).map(customSetRow),
    ];

    return {
      sets: withCustom,
      macros,
      configured: true,
      signedIn: true,
      notice: null,
      start: window.start,
      end: window.end,
    };
  } catch (error) {
    return {
      sets: [],
      macros: emptyMacros,
      configured: true,
      signedIn: false,
      notice: error instanceof Error ? error.message : "Could not load dashboard training data.",
      start: window.start,
      end: window.end,
    };
  }
}

export function setsTargetingMuscle(
  sets: readonly DashboardTrainingSet[],
  muscle: TrackedMuscleId | null,
): DashboardTrainingSet[] {
  if (!muscle) return [...sets];
  return sets.filter((set) => setTouchesMuscle(set, muscle));
}

export function bestEstimatedOneRepMax(
  sets: readonly DashboardTrainingSet[],
): { exerciseName: string; weightKg: number; reps: number; e1rm: number } | null {
  let best: { exerciseName: string; weightKg: number; reps: number; e1rm: number } | null = null;
  for (const set of sets) {
    if (set.setKind === "warmup") continue;
    const e1rm = estimatedOneRepMax(set.weightKg, set.reps);
    if (e1rm <= 0) continue;
    if (!best || e1rm > best.e1rm) {
      best = {
        exerciseName: set.exerciseName,
        weightKg: set.weightKg,
        reps: set.reps,
        e1rm,
      };
    }
  }
  return best;
}

async function fetchSets(
  db: TrainingTables,
  userId: string,
  start: string,
  end: string,
): Promise<DashboardTrainingSet[]> {
  const logs = await eachPage((from, to) =>
    db
      .from("workout_logs")
      .select("id,performed_on")
      .eq("profile_id", userId)
      .gte("performed_on", start)
      .lte("performed_on", end)
      .order("performed_on")
      .range(from, to),
  );
  if (logs.length === 0) return [];

  const performedOn = new Map(logs.map((log) => [Number(log.id), log.performed_on]));
  const setRows: SetRow[] = [];
  for (const chunk of chunks([...performedOn.keys()])) {
    const page = await eachPage((from, to) =>
      db
        .from("workout_sets")
        .select(
          "id,workout_log_id,master_exercise_id,set_kind,weight_kg,reps,is_pr,pr_type,created_at",
        )
        .eq("profile_id", userId)
        .in("workout_log_id", chunk)
        .range(from, to),
    );
    setRows.push(...page);
  }

  const exerciseIds = [...new Set(setRows.map((set) => Number(set.master_exercise_id)))];
  const exercises = new Map<number, { name: string; muscles: string[] }>();
  for (const chunk of chunks(exerciseIds)) {
    const rows = await eachPage((from, to) =>
      db.from("master_exercises").select("id,name,primary_muscles").in("id", chunk).range(from, to),
    );
    for (const row of rows) {
      exercises.set(Number(row.id), {
        name: row.name,
        muscles: Array.isArray(row.primary_muscles) ? row.primary_muscles : [],
      });
    }
  }

  return setRows.flatMap((set) => {
    const date = performedOn.get(Number(set.workout_log_id));
    if (!date) return [];
    const exercise = exercises.get(Number(set.master_exercise_id));
    const prType = parsePrType(set.pr_type);
    return [
      {
        id: Number(set.id),
        performedOn: date,
        weightKg: asNumber(set.weight_kg),
        reps: asNumber(set.reps),
        setKind: set.set_kind,
        muscles: exercise?.muscles ?? [],
        exerciseId: Number(set.master_exercise_id),
        exerciseName: exercise?.name ?? "Exercise",
        isPr: set.is_pr === true || prType != null,
        prType,
        createdAt: set.created_at,
      },
    ];
  });
}

async function fetchMacroAverage(
  db: TrainingTables,
  userId: string,
  start: string,
  end: string,
): Promise<MacroAverage> {
  const rows = await eachPage((from, to) =>
    db
      .from("meal_logs")
      .select("eaten_on,calories_kcal,protein_g,carbs_g,fat_g")
      .eq("profile_id", userId)
      .gte("eaten_on", start)
      .lte("eaten_on", end)
      .order("eaten_on")
      .range(from, to),
  );

  const byDay = new Map<string, { calories: number; protein: number; carbs: number; fat: number }>();
  for (const row of rows) {
    const day = row.eaten_on;
    const current = byDay.get(day) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
    current.calories += asNumber(row.calories_kcal);
    current.protein += asNumber(row.protein_g);
    current.carbs += asNumber(row.carbs_g);
    current.fat += asNumber(row.fat_g);
    byDay.set(day, current);
  }

  const daysWithLogs = byDay.size;
  if (daysWithLogs === 0) {
    return { calories: 0, protein: 0, carbs: 0, fat: 0, daysWithLogs: 0 };
  }

  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  for (const day of byDay.values()) {
    calories += day.calories;
    protein += day.protein;
    carbs += day.carbs;
    fat += day.fat;
  }

  return {
    calories: round(calories / daysWithLogs),
    protein: round(protein / daysWithLogs),
    carbs: round(carbs / daysWithLogs),
    fat: round(fat / daysWithLogs),
    daysWithLogs,
  };
}

async function eachPage<T>(query: (from: number, to: number) => PromiseLike<QueryResult<T[]>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await query(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

function chunks(ids: readonly number[]): number[][] {
  const groups: number[][] = [];
  for (let index = 0; index < ids.length; index += ID_CHUNK) {
    groups.push(ids.slice(index, index + ID_CHUNK));
  }
  return groups;
}

async function loadTrainingPreferences(db: TrainingTables, userId: string): Promise<unknown> {
  const { data, error } = await db.from("profiles").select("preferences").eq("id", userId).maybeSingle();
  if (error) return {};
  return data?.preferences ?? {};
}

function customSetRow(set: HeatmapSet, index: number): DashboardTrainingSet {
  return {
    id: -1_000_000 - index,
    performedOn: set.performedOn,
    weightKg: set.weightKg,
    reps: set.reps,
    setKind: set.setKind,
    muscles: set.muscles,
    contributions: set.contributions,
    exerciseId: set.exerciseId ?? 0,
    exerciseName: set.exerciseName ?? "Custom exercise",
    isPr: false,
    prType: null,
    createdAt: `${set.performedOn}T00:00:00.000Z`,
  };
}

async function currentUserId(db: TrainingTables): Promise<string | null> {
  const { data, error } = await db.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") throw new Error(error.message);
  return practiceActorId(data.user?.id ?? null);
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

function parsePrType(value: string | null): PrType | null {
  if (!value || !PR_TYPES.has(value)) return null;
  return value as PrType;
}

function asNumber(value: number | string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function shiftDays(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match?.[1] || !match[2] || !match[3]) return isoDate;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
