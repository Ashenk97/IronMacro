import {
  combineHeatmapSets,
  missingCustomExerciseSets,
  muscleHeatWindow,
  stampCustomExercises,
  weeklyMuscleVolume,
  type HeatmapSet,
  type IronMacroClient,
  type LocalHeatmapSet,
  type WeeklyMuscleHeat,
} from "@ironmacro/db";

import { loadCustomExercises } from "@/lib/custom-exercises";

import { openSqliteCatalogStore } from "@/lib/catalog-cache/sqlite";
import { supabase } from "@/lib/supabase";
import { openSqliteWorkoutStore } from "@/lib/workout-sync/sqlite";

export interface MobileMuscleHeat {
  heat: WeeklyMuscleHeat;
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

export async function loadMobileMuscleHeat(today = new Date()): Promise<MobileMuscleHeat> {
  const { start, end } = muscleHeatWindow(today);
  const workouts = await openSqliteWorkoutStore();
  const catalog = await openSqliteCatalogStore();
  const rows = await workouts.listBetween(start, end);
  const muscles = await catalog.exerciseMuscles(rows.map((row) => row.exerciseId));
  const local: LocalHeatmapSet[] = rows.map((row) => ({
    performedOn: row.performedOn,
    weightKg: row.weightKg,
    reps: row.reps,
    remoteId: row.remoteId,
    muscles: muscles.get(row.exerciseId) ?? [],
    exerciseId: row.exerciseId,
  }));

  const custom = await loadCustomExercises().catch(() => []);
  const weigh = (rows: HeatmapSet[]) => {
    const stamped = stampCustomExercises(rows, custom);
    return weeklyMuscleVolume([...stamped, ...missingCustomExerciseSets(stamped, custom)], today);
  };

  if (!supabase) {
    const heat = weigh(combineHeatmapSets(local, [], false));
    return {
      heat,
      notice:
        heat.total > 0
          ? null
          : "Supabase is not configured, so the past 7 days of training volume cannot be loaded.",
    };
  }

  try {
    const remote = await fetchRemoteSets(supabase, start, end);
    if (!remote.signedIn) {
      const heat = weigh(combineHeatmapSets(local, [], false));
      return {
        heat,
        notice:
          heat.total > 0
            ? "Sign in to include workouts from your account."
            : "Sign in to see the past 7 days of training volume.",
      };
    }
    const heat = weigh(combineHeatmapSets(local, remote.sets, true));
    return {
      heat,
      notice: heat.total > 0 ? null : "No working sets in the past 7 days.",
    };
  } catch (error) {
    const heat = weigh(combineHeatmapSets(local, [], false));
    return {
      heat,
      notice: error instanceof Error ? error.message : "Could not load training volume.",
    };
  }
}

async function fetchRemoteSets(
  client: IronMacroClient,
  start: string,
  end: string,
): Promise<{ signedIn: boolean; sets: HeatmapSet[] }> {
  const db = client as unknown as VolumeTables;
  const { data, error } = await db.auth.getUser();
  if (!data.user) {
    if (error && error.name !== "AuthSessionMissingError") throw new Error(error.message);
    return { signedIn: false, sets: [] };
  }

  const userId = data.user.id;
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
  if (logs.length === 0) return { signedIn: true, sets: [] };

  const performedOn = new Map(logs.map((log) => [Number(log.id), log.performed_on]));
  const sets: SetRow[] = [];
  for (const chunk of chunks([...performedOn.keys()])) {
    const page = await eachPage((from, to) =>
      db
        .from("workout_sets")
        .select("workout_log_id,master_exercise_id,set_kind,weight_kg,reps")
        .eq("profile_id", userId)
        .in("workout_log_id", chunk)
        .range(from, to),
    );
    sets.push(...page);
  }

  const exerciseIds = [...new Set(sets.map((set) => Number(set.master_exercise_id)))];
  const muscleByExercise = new Map<number, string[]>();
  for (const chunk of chunks(exerciseIds)) {
    const rows = await eachPage((from, to) =>
      db.from("master_exercises").select("id,primary_muscles").in("id", chunk).range(from, to),
    );
    for (const row of rows) {
      muscleByExercise.set(Number(row.id), Array.isArray(row.primary_muscles) ? row.primary_muscles : []);
    }
  }

  return {
    signedIn: true,
    sets: sets.flatMap((set) => {
      const date = performedOn.get(Number(set.workout_log_id));
      if (!date) return [];
      const weightKg = Number(set.weight_kg);
      const reps = Number(set.reps);
      return [
        {
          performedOn: date,
          weightKg: Number.isFinite(weightKg) ? weightKg : 0,
          reps: Number.isFinite(reps) ? reps : 0,
          setKind: set.set_kind,
          muscles: muscleByExercise.get(Number(set.master_exercise_id)) ?? [],
        },
      ];
    }),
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
