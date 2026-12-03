import {
  buildConsistencyDays,
  consistencyColumns,
  consistencyQueryRange,
  isSupabaseConfigured,
  practiceActorId,
  readMacroTargets,
  type ConsistencyDay,
  type ConsistencyLogs,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";
import { DEFAULT_DAILY_STACK } from "@/lib/nutrition";

export interface ConsistencyMatrixResult {
  columns: string[][];
  days: ConsistencyDay[];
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
  eq(column: string, value: string | number | boolean): Filter<T>;
  gte(column: string, value: string): Filter<T>;
  lte(column: string, value: string): Filter<T>;
  in(column: string, values: readonly (string | number)[]): Filter<T>;
  order(column: string, options?: { ascending: boolean }): Filter<T>;
  limit(count: number): PromiseLike<QueryResult<T>>;
  range(from: number, to: number): PromiseLike<QueryResult<T>>;
}

interface ConsistencyTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "profiles"): {
    select(columns: string): {
      eq(column: string, value: string): {
        maybeSingle(): Promise<QueryResult<{ preferences: unknown }>>;
      };
    };
  };
  from(table: "user_default_supplements"): { select(columns: string): Filter<{ supplement_id: number }[]> };
  from(table: "master_supplements"): { select(columns: string): Filter<{ id: number; slug: string }[]> };
  from(table: "meal_logs"): { select(columns: string): Filter<MealRow[]> };
  from(table: "daily_supplements"): { select(columns: string): Filter<SupplementRow[]> };
  from(table: "workout_logs"): { select(columns: string): Filter<LogRow[]> };
  from(table: "workout_sets"): { select(columns: string): Filter<SetRow[]> };
}

interface MealRow {
  eaten_on: string;
  calories_kcal: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fat_g: number | string;
}

interface SupplementRow {
  taken_on: string;
  supplement_id: number;
  taken: boolean | null;
}

interface LogRow {
  id: number;
  performed_on: string;
}

interface SetRow {
  workout_log_id: number;
  tonnage_kg: number | string | null;
}

const PAGE_SIZE = 1000;
const ID_CHUNK = 100;

export async function loadConsistencyMatrix(today = new Date()): Promise<ConsistencyMatrixResult> {
  const columns = consistencyColumns(today);
  const dates = columns.flat();
  const range = consistencyQueryRange(today);

  if (!configured()) {
    return blank(columns, dates, false, false, "Supabase is not configured.");
  }

  try {
    const db = createClient() as unknown as ConsistencyTables;
    const userId = await currentUserId(db);
    if (!userId) {
      return blank(columns, dates, true, false, "Sign in to score the last 365 days.");
    }

    const [preferences, requiredSupplementIds, meals, supplements, logs] = await Promise.all([
      loadPreferences(db, userId),
      loadRequiredSupplementIds(db, userId),
      fetchMeals(db, userId, range.start, range.end),
      fetchSupplements(db, userId, range.start, range.end),
      fetchLogs(db, userId, range.start, range.end),
    ]);
    const workouts = await fetchWorkoutTonnage(db, userId, logs);
    const targets = readMacroTargets(preferences);
    const consistencyLogs: ConsistencyLogs = {
      calorieTarget: targets.calories,
      proteinTarget: targets.protein,
      requiredSupplementIds,
      meals,
      supplements,
      workouts,
    };

    return {
      columns,
      days: buildConsistencyDays(dates, consistencyLogs),
      configured: true,
      signedIn: true,
      notice: null,
    };
  } catch (error) {
    return blank(
      columns,
      dates,
      true,
      false,
      error instanceof Error ? error.message : "Could not load consistency.",
    );
  }
}

function blank(
  columns: string[][],
  dates: readonly string[],
  configured: boolean,
  signedIn: boolean,
  notice: string,
): ConsistencyMatrixResult {
  const targets = readMacroTargets(null);
  return {
    columns,
    days: buildConsistencyDays(dates, {
      calorieTarget: targets.calories,
      proteinTarget: targets.protein,
      requiredSupplementIds: [],
      meals: [],
      supplements: [],
      workouts: [],
    }),
    configured,
    signedIn,
    notice,
  };
}

async function loadPreferences(db: ConsistencyTables, userId: string): Promise<unknown> {
  const { data, error } = await db.from("profiles").select("preferences").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.preferences ?? null;
}

async function loadRequiredSupplementIds(db: ConsistencyTables, userId: string): Promise<number[]> {
  const { data, error } = await db
    .from("user_default_supplements")
    .select("supplement_id")
    .eq("profile_id", userId)
    .limit(100);
  if (error) throw new Error(error.message);
  const saved = [...new Set((data ?? []).map((row) => Number(row.supplement_id)).filter((id) => id > 0))];
  if (saved.length > 0) return saved;

  const { data: catalog, error: catalogError } = await db
    .from("master_supplements")
    .select("id,slug")
    .in("slug", [...DEFAULT_DAILY_STACK])
    .limit(20);
  if (catalogError) throw new Error(catalogError.message);
  return [...new Set((catalog ?? []).map((row) => Number(row.id)).filter((id) => id > 0))];
}

async function fetchMeals(
  db: ConsistencyTables,
  userId: string,
  start: string,
  end: string,
): Promise<ConsistencyLogs["meals"]> {
  const rows = await eachPage((from, to) =>
    db
      .from("meal_logs")
      .select("id,eaten_on,calories_kcal,protein_g,carbs_g,fat_g")
      .eq("profile_id", userId)
      .gte("eaten_on", start)
      .lte("eaten_on", end)
      .order("id", { ascending: true })
      .range(from, to),
  );
  return rows.map((row) => ({
    eatenOn: row.eaten_on,
    calories: asNumber(row.calories_kcal),
    protein: asNumber(row.protein_g),
    carbs: asNumber(row.carbs_g),
    fat: asNumber(row.fat_g),
  }));
}

async function fetchSupplements(
  db: ConsistencyTables,
  userId: string,
  start: string,
  end: string,
): Promise<ConsistencyLogs["supplements"]> {
  const rows = await eachPage((from, to) =>
    db
      .from("daily_supplements")
      .select("id,taken_on,supplement_id,taken")
      .eq("profile_id", userId)
      .gte("taken_on", start)
      .lte("taken_on", end)
      .order("id", { ascending: true })
      .range(from, to),
  );
  return rows.map((row) => ({
    takenOn: row.taken_on,
    supplementId: Number(row.supplement_id),
    taken: row.taken === true,
  }));
}

async function fetchLogs(
  db: ConsistencyTables,
  userId: string,
  start: string,
  end: string,
): Promise<LogRow[]> {
  return eachPage((from, to) =>
    db
      .from("workout_logs")
      .select("id,performed_on")
      .eq("profile_id", userId)
      .gte("performed_on", start)
      .lte("performed_on", end)
      .order("id", { ascending: true })
      .range(from, to),
  );
}

async function fetchWorkoutTonnage(
  db: ConsistencyTables,
  userId: string,
  logs: readonly LogRow[],
): Promise<ConsistencyLogs["workouts"]> {
  const performedOn = new Map(logs.map((log) => [Number(log.id), log.performed_on]));
  if (performedOn.size === 0) return [];

  const tonnage = new Map<string, number>();
  for (const date of performedOn.values()) tonnage.set(date, tonnage.get(date) ?? 0);

  for (const chunk of chunks([...performedOn.keys()])) {
    const rows = await eachPage((from, to) =>
      db
        .from("workout_sets")
        .select("id,workout_log_id,tonnage_kg")
        .eq("profile_id", userId)
        .in("workout_log_id", chunk)
        .order("id", { ascending: true })
        .range(from, to),
    );
    for (const row of rows) {
      const date = performedOn.get(Number(row.workout_log_id));
      if (!date) continue;
      tonnage.set(date, (tonnage.get(date) ?? 0) + asNumber(row.tonnage_kg));
    }
  }

  return [...tonnage.entries()].map(([performedOnDate, tonnageKg]) => ({
    performedOn: performedOnDate,
    tonnageKg,
  }));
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

async function currentUserId(db: ConsistencyTables): Promise<string | null> {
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

function asNumber(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}
