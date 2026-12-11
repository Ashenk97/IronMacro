import {
  isSupabaseConfigured,
  practiceActorId,
  muscleHeatWindow,
  missingCustomExerciseSets,
  readCustomExercises,
  stampCustomExercises,
  weeklyMuscleVolume,
  weeklyVolumeLandmarks,
  type WeeklyMuscleHeat,
  type WeeklyVolumeLandmarks,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";
import {
  muscleTotals,
  volumeWindow,
  weeklyVolume,
  type MuscleTotal,
  type VolumeSet,
  type VolumeWeek,
} from "@/lib/weekly-volume";

export interface WorkoutVolumeResult {
  weeks: VolumeWeek[];
  muscles: MuscleTotal[];
  configured: boolean;
  signedIn: boolean;
  notice: string | null;
}

export interface MuscleHeatmapResult {
  heat: WeeklyMuscleHeat;
  configured: boolean;
  signedIn: boolean;
  notice: string | null;
}

export interface VolumeLandmarksResult {
  landmarks: WeeklyVolumeLandmarks;
  configured: boolean;
  signedIn: boolean;
  notice: string | null;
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
  eq(column: string, value: string | number): Filter<T>;
  gte(column: string, value: string): Filter<T>;
  lte(column: string, value: string): Filter<T>;
  in(column: string, values: readonly number[]): Filter<T>;
  order(column: string): Filter<T>;
  range(from: number, to: number): PromiseLike<QueryResult<T>>;
}

interface VolumeTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "workout_logs"): {
    select(columns: string): Filter<LogRow[]>;
  };
  from(table: "workout_sets"): {
    select(columns: string): Filter<SetRow[]>;
  };
  from(table: "master_exercises"): {
    select(columns: string): Filter<ExerciseRow[]>;
  };
  from(table: "profiles"): {
    select(columns: string): {
      eq(column: string, value: string): PromiseLike<QueryResult<ProfileRow[]>>;
    };
  };
}

interface ProfileRow {
  preferences: unknown;
}

interface LogRow {
  id: number;
  performed_on: string;
}

interface SetRow {
  workout_log_id: number;
  master_exercise_id: number;
  set_kind: string;
  weight_kg: number | string;
  reps: number | string;
}

interface ExerciseRow {
  id: number;
  primary_muscles: string[] | null;
}

const PAGE_SIZE = 1000;
const ID_CHUNK = 100;

export async function loadWorkoutVolume(today = new Date()): Promise<WorkoutVolumeResult> {
  const emptyWeeks = weeklyVolume([], today);
  if (!configured()) {
    return {
      weeks: emptyWeeks,
      muscles: [],
      configured: false,
      signedIn: false,
      notice: "Supabase is not configured, so training volume cannot be loaded.",
    };
  }

  try {
    const db = createClient() as unknown as VolumeTables;
    const userId = await currentUserId(db);
    if (!userId) {
      return {
        weeks: emptyWeeks,
        muscles: [],
        configured: true,
        signedIn: false,
        notice: "Sign in to see training volume.",
      };
    }

    const { start, end } = volumeWindow(today);
    const sets = await fetchVolumeSets(db, userId, start, end);
    const weeks = weeklyVolume(sets, today);
    const hasVolume = weeks.some((week) => week.total > 0);
    return {
      weeks,
      muscles: muscleTotals(weeks),
      configured: true,
      signedIn: true,
      notice: hasVolume ? null : "No working sets in the last 12 weeks.",
    };
  } catch (error) {
    return {
      weeks: emptyWeeks,
      muscles: [],
      configured: true,
      signedIn: false,
      notice: error instanceof Error ? error.message : "Could not load training volume.",
    };
  }
}

export async function loadMuscleHeatmap(today = new Date()): Promise<MuscleHeatmapResult> {
  const empty = weeklyMuscleVolume([], today);
  if (!configured()) {
    return {
      heat: empty,
      configured: false,
      signedIn: false,
      notice: "Supabase is not configured, so the past 7 days of training volume cannot be loaded.",
    };
  }

  try {
    const db = createClient() as unknown as VolumeTables;
    const userId = await currentUserId(db);
    if (!userId) {
      return {
        heat: empty,
        configured: true,
        signedIn: false,
        notice: "Sign in to see the past 7 days of training volume.",
      };
    }

    const { start, end } = muscleHeatWindow(today);
    const [sets, preferences] = await Promise.all([
      fetchVolumeSets(db, userId, start, end),
      loadProfilePreferences(db, userId),
    ]);
    const heat = weeklyMuscleVolume(withCustomSets(sets, preferences), today);
    return {
      heat,
      configured: true,
      signedIn: true,
      notice: heat.total > 0 ? null : "No working sets in the past 7 days.",
    };
  } catch (error) {
    return {
      heat: empty,
      configured: true,
      signedIn: false,
      notice: error instanceof Error ? error.message : "Could not load training volume.",
    };
  }
}

export async function loadVolumeLandmarks(today = new Date()): Promise<VolumeLandmarksResult> {
  const empty = weeklyVolumeLandmarks([], today);
  if (!configured()) {
    return {
      landmarks: empty,
      configured: false,
      signedIn: false,
      notice: "Supabase is not configured, so weekly volume landmarks cannot be loaded.",
    };
  }

  try {
    const db = createClient() as unknown as VolumeTables;
    const userId = await currentUserId(db);
    if (!userId) {
      return {
        landmarks: empty,
        configured: true,
        signedIn: false,
        notice: "Sign in to track weekly volume landmarks.",
      };
    }

    const preferences = await loadProfilePreferences(db, userId);
    const landmarksWindow = weeklyVolumeLandmarks([], today, preferences);
    const sets = await fetchVolumeSets(db, userId, landmarksWindow.priorStart, landmarksWindow.end);
    const landmarks = weeklyVolumeLandmarks(withCustomSets(sets, preferences), today, preferences);
    const hasSets = landmarks.muscles.some((muscle) => muscle.sets > 0 || muscle.priorSets > 0);
    return {
      landmarks,
      configured: true,
      signedIn: true,
      notice: hasSets ? null : "No working sets in the past two weeks.",
    };
  } catch (error) {
    return {
      landmarks: empty,
      configured: true,
      signedIn: false,
      notice: error instanceof Error ? error.message : "Could not load volume landmarks.",
    };
  }
}

function withCustomSets(sets: readonly VolumeSet[], preferences: unknown): VolumeSet[] {
  const custom = readCustomExercises(preferences);
  const stamped = stampCustomExercises(sets, custom);
  return [...stamped, ...missingCustomExerciseSets(stamped, custom)];
}

async function loadProfilePreferences(db: VolumeTables, userId: string): Promise<unknown> {
  const { data, error } = await db.from("profiles").select("preferences").eq("id", userId);
  if (error) throw new Error(error.message);
  return data?.[0]?.preferences ?? {};
}

async function fetchVolumeSets(db: VolumeTables, userId: string, start: string, end: string): Promise<VolumeSet[]> {
  const logs = await loadLogs(db, userId, start, end);
  if (logs.length === 0) return [];

  const performedOn = new Map(logs.map((log) => [Number(log.id), log.performed_on]));
  const sets = await loadSets(db, userId, [...performedOn.keys()]);
  const exerciseIds = [...new Set(sets.map((set) => Number(set.master_exercise_id)))];
  const muscles = await loadMuscles(db, exerciseIds);

  return sets.flatMap((set) => {
    const date = performedOn.get(Number(set.workout_log_id));
    if (!date) return [];
    return [
      {
        performedOn: date,
        weightKg: asNumber(set.weight_kg),
        reps: asNumber(set.reps),
        setKind: set.set_kind,
        muscles: muscles.get(Number(set.master_exercise_id)) ?? [],
        exerciseId: Number(set.master_exercise_id),
      },
    ];
  });
}

async function loadLogs(db: VolumeTables, userId: string, start: string, end: string): Promise<LogRow[]> {
  return eachPage((from, to) =>
    db
      .from("workout_logs")
      .select("id,performed_on")
      .eq("profile_id", userId)
      .gte("performed_on", start)
      .lte("performed_on", end)
      .order("performed_on")
      .range(from, to),
  );
}

async function loadSets(db: VolumeTables, userId: string, logIds: readonly number[]): Promise<SetRow[]> {
  const rows: SetRow[] = [];
  for (const chunk of chunks(logIds)) {
    const page = await eachPage((from, to) =>
      db
        .from("workout_sets")
        .select("workout_log_id,master_exercise_id,set_kind,weight_kg,reps")
        .eq("profile_id", userId)
        .in("workout_log_id", chunk)
        .range(from, to),
    );
    rows.push(...page);
  }
  return rows;
}

async function loadMuscles(db: VolumeTables, exerciseIds: readonly number[]): Promise<Map<number, string[]>> {
  const muscles = new Map<number, string[]>();
  for (const chunk of chunks(exerciseIds)) {
    const rows = await eachPage((from, to) =>
      db.from("master_exercises").select("id,primary_muscles").in("id", chunk).range(from, to),
    );
    for (const row of rows) {
      muscles.set(Number(row.id), Array.isArray(row.primary_muscles) ? row.primary_muscles : []);
    }
  }
  return muscles;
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

async function currentUserId(db: VolumeTables): Promise<string | null> {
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

function asNumber(value: number | string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
