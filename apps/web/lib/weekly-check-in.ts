"use client";

import {
  adaptiveTdeeQueryRange,
  applyWeeklyCheckIn,
  buildWeeklyCheckIn,
  isSupabaseConfigured,
  practiceActorId,
  type CalorieDayLog,
  type WeeklyCheckIn,
  type WeeklyCheckInDecision,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";

export interface WeeklyCheckInLoad {
  asOf: string;
  checkIn: WeeklyCheckIn;
  preferences: unknown;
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
  eq(column: string, value: string): Filter<T>;
  gte(column: string, value: string): Filter<T>;
  lte(column: string, value: string): Filter<T>;
  order(column: string, options?: { ascending: boolean }): Filter<T>;
  range(from: number, to: number): PromiseLike<QueryResult<T>>;
}

interface CheckInTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "meal_logs"): { select(columns: string): Filter<MealRow[]> };
  from(table: "body_measurements"): { select(columns: string): Filter<WeightRow[]> };
  from(table: "profiles"): {
    select(columns: "preferences"): {
      eq(column: "id", value: string): {
        maybeSingle(): PromiseLike<QueryResult<{ preferences: unknown }>>;
      };
    };
    update(values: { preferences: Record<string, unknown> }): {
      eq(column: "id", value: string): PromiseLike<{ error: QueryError | null }>;
    };
  };
}

interface MealRow {
  eaten_on: string;
  calories_kcal: number | string | null;
}

interface WeightRow {
  measured_on: string;
  bodyweight: number | string | null;
}

const PAGE_SIZE = 1000;

export async function loadWeeklyCheckIn(asOf: string): Promise<WeeklyCheckInLoad> {
  const empty = buildWeeklyCheckIn({ asOf, weights: [], calories: [] });
  if (!configured()) {
    return {
      asOf,
      checkIn: empty,
      preferences: {},
      configured: false,
      signedIn: false,
      notice: "Supabase is not configured.",
    };
  }

  try {
    const db = createClient() as unknown as CheckInTables;
    const userId = await currentUserId(db);
    if (!userId) {
      return {
        asOf,
        checkIn: empty,
        preferences: {},
        configured: true,
        signedIn: false,
        notice: "Sign in to apply the weekly check-in.",
      };
    }

    const range = adaptiveTdeeQueryRange(asOf);
    const [preferences, meals, weights] = await Promise.all([
      fetchPreferences(db, userId),
      fetchMeals(db, userId, range.calorieStart, range.end),
      fetchWeights(db, userId, range.weightStart, range.end),
    ]);

    return {
      asOf,
      checkIn: buildWeeklyCheckIn({
        asOf,
        preferences,
        calories: meals,
        weights,
      }),
      preferences,
      configured: true,
      signedIn: true,
      notice: null,
    };
  } catch (error) {
    return {
      asOf,
      checkIn: empty,
      preferences: {},
      configured: true,
      signedIn: true,
      notice: error instanceof Error ? error.message : "Could not load the weekly check-in.",
    };
  }
}

export async function saveWeeklyCheckIn(
  decision: WeeklyCheckInDecision,
): Promise<{ notice: string | null }> {
  if (!configured()) return { notice: "Supabase is not configured." };

  try {
    const db = createClient() as unknown as CheckInTables;
    const userId = await currentUserId(db);
    if (!userId) return { notice: "Sign in to apply the weekly check-in." };

    const existing = await fetchPreferences(db, userId);
    const preferences = applyWeeklyCheckIn(existing, decision);
    const { error } = await db.from("profiles").update({ preferences }).eq("id", userId);
    if (error) throw new Error(error.message);
    return { notice: null };
  } catch (error) {
    return {
      notice: error instanceof Error ? error.message : "Could not save the weekly check-in.",
    };
  }
}

async function fetchPreferences(db: CheckInTables, userId: string): Promise<unknown> {
  const { data, error } = await db.from("profiles").select("preferences").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.preferences ?? {};
}

async function fetchMeals(
  db: CheckInTables,
  userId: string,
  start: string,
  end: string,
): Promise<CalorieDayLog[]> {
  const rows = await eachPage((from, to) =>
    db
      .from("meal_logs")
      .select("id,eaten_on,calories_kcal")
      .eq("profile_id", userId)
      .gte("eaten_on", start)
      .lte("eaten_on", end)
      .order("id", { ascending: true })
      .range(from, to),
  );
  return rows.map((row) => ({ eatenOn: row.eaten_on, calories: asNumber(row.calories_kcal) }));
}

async function fetchWeights(db: CheckInTables, userId: string, start: string, end: string) {
  const rows = await eachPage((from, to) =>
    db
      .from("body_measurements")
      .select("id,measured_on,bodyweight")
      .eq("profile_id", userId)
      .gte("measured_on", start)
      .lte("measured_on", end)
      .order("id", { ascending: true })
      .range(from, to),
  );
  return rows.map((row) => ({
    measuredOn: row.measured_on,
    bodyweight: asNullable(row.bodyweight),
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

async function currentUserId(db: CheckInTables): Promise<string | null> {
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

function asNullable(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
