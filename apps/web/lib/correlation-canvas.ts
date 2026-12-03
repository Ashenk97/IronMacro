import {
  buildCorrelationSeries,
  correlationQueryRange,
  isSupabaseConfigured,
  practiceActorId,
  type CorrelationPoint,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";

export interface CorrelationCanvasResult {
  points: CorrelationPoint[];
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

interface CorrelationTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "meal_logs"): { select(columns: string): Filter<MealRow[]> };
  from(table: "body_measurements"): { select(columns: string): Filter<WeightRow[]> };
  from(table: "workout_logs"): { select(columns: string): Filter<LogRow[]> };
  from(table: "workout_sets"): { select(columns: string): Filter<SetRow[]> };
}

interface MealRow {
  eaten_on: string;
  calories_kcal: number | string | null;
}

interface WeightRow {
  measured_on: string;
  bodyweight: number | string | null;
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

export async function loadCorrelationCanvas(today = new Date()): Promise<CorrelationCanvasResult> {
  const end = localDateISO(today);
  const range = correlationQueryRange(end);
  const empty = buildCorrelationSeries({ end });

  if (!configured()) {
    return { points: empty, configured: false, signedIn: false, notice: "Supabase is not configured." };
  }

  try {
    const db = createClient() as unknown as CorrelationTables;
    const userId = await currentUserId(db);
    if (!userId) {
      return {
        points: empty,
        configured: true,
        signedIn: false,
        notice: "Sign in to plot weight, calories, and tonnage.",
      };
    }

    const [meals, weights, logs] = await Promise.all([
      fetchMeals(db, userId, range.visibleStart, range.end),
      fetchWeights(db, userId, range.weightStart, range.end),
      fetchLogs(db, userId, range.volumeStart, range.end),
    ]);
    const tonnage = await fetchTonnage(db, userId, logs);
    return {
      points: buildCorrelationSeries({
        end,
        days: [
          ...meals.map((meal) => ({ date: meal.eaten_on, calories: asNumber(meal.calories_kcal) })),
          ...tonnage,
        ],
        weights: weights.map((row) => ({
          measuredOn: row.measured_on,
          bodyweight: asNullable(row.bodyweight),
        })),
      }),
      configured: true,
      signedIn: true,
      notice: null,
    };
  } catch (error) {
    return {
      points: empty,
      configured: true,
      signedIn: true,
      notice: error instanceof Error ? error.message : "Could not load the correlation canvas.",
    };
  }
}

async function fetchMeals(db: CorrelationTables, userId: string, start: string, end: string): Promise<MealRow[]> {
  return eachPage((from, to) =>
    db
      .from("meal_logs")
      .select("id,eaten_on,calories_kcal")
      .eq("profile_id", userId)
      .gte("eaten_on", start)
      .lte("eaten_on", end)
      .order("id", { ascending: true })
      .range(from, to),
  );
}

async function fetchWeights(
  db: CorrelationTables,
  userId: string,
  start: string,
  end: string,
): Promise<WeightRow[]> {
  return eachPage((from, to) =>
    db
      .from("body_measurements")
      .select("id,measured_on,bodyweight")
      .eq("profile_id", userId)
      .gte("measured_on", start)
      .lte("measured_on", end)
      .order("id", { ascending: true })
      .range(from, to),
  );
}

async function fetchLogs(db: CorrelationTables, userId: string, start: string, end: string): Promise<LogRow[]> {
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

async function fetchTonnage(
  db: CorrelationTables,
  userId: string,
  logs: readonly LogRow[],
): Promise<{ date: string; tonnageKg: number }[]> {
  const performedOn = new Map(logs.map((log) => [Number(log.id), log.performed_on]));
  if (performedOn.size === 0) return [];

  const tonnage = new Map<string, number>();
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

  return [...tonnage.entries()].map(([date, tonnageKg]) => ({ date, tonnageKg }));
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

async function currentUserId(db: CorrelationTables): Promise<string | null> {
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

function localDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function asNumber(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asNullable(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
