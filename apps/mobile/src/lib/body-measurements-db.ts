import { isSupabaseConfigured, type BodyMeasurementSample } from "@ironmacro/db";

import { localDateISO } from "@/lib/nutrition";
import { supabase } from "@/lib/supabase";

export interface BodyMeasurementWrite {
  measuredOn?: string;
  bodyweight?: number | null;
  waist?: number | null;
  chest?: number | null;
  shoulders?: number | null;
}

interface QueryError {
  message: string;
  name?: string;
}

interface BodyClient {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "body_measurements"): {
    select(columns: string): {
      eq(column: string, value: string): {
        order(column: string, options: { ascending: boolean }): {
          limit(count: number): Promise<{
            data: MeasurementRow[] | null;
            error: QueryError | null;
          }>;
        };
      };
    };
    upsert(
      values: Record<string, unknown>,
      options: { onConflict: string },
    ): Promise<{ error: QueryError | null }>;
  };
}

interface MeasurementRow {
  measured_on: string;
  bodyweight: number | string | null;
  body_fat_pct: number | string | null;
  neck: number | string | null;
  shoulders: number | string | null;
  chest: number | string | null;
  waist: number | string | null;
  left_arm: number | string | null;
  right_arm: number | string | null;
  left_thigh: number | string | null;
  right_thigh: number | string | null;
  left_calf: number | string | null;
  right_calf: number | string | null;
}

export async function loadBodyMeasurements(limit = 90): Promise<{
  samples: BodyMeasurementSample[];
  notice: string | null;
}> {
  if (!configured() || !supabase) {
    return { samples: [], notice: "Supabase is not configured." };
  }

  const db = supabase as unknown as BodyClient;
  const { data: auth, error: authError } = await db.auth.getUser();
  if (!auth.user) {
    if (authError && authError.name !== "AuthSessionMissingError") {
      return { samples: [], notice: authError.message };
    }
    return { samples: [], notice: "Sign in to load physique check-ins." };
  }

  const { data, error } = await db
    .from("body_measurements")
    .select(
      "measured_on,bodyweight,body_fat_pct,neck,shoulders,chest,waist,left_arm,right_arm,left_thigh,right_thigh,left_calf,right_calf",
    )
    .eq("profile_id", auth.user.id)
    .order("measured_on", { ascending: true })
    .limit(limit);

  if (error) return { samples: [], notice: error.message };
  return {
    samples: (data ?? []).map(toSample),
    notice: (data ?? []).length === 0 ? "No check-ins yet." : null,
  };
}

export async function upsertBodyMeasurement(
  input: BodyMeasurementWrite,
): Promise<{ notice: string | null }> {
  if (!configured() || !supabase) return { notice: "Supabase is not configured." };

  const db = supabase as unknown as BodyClient;
  const { data: auth, error: authError } = await db.auth.getUser();
  if (!auth.user) {
    if (authError && authError.name !== "AuthSessionMissingError") {
      return { notice: authError.message };
    }
    return { notice: "Sign in to save a check-in." };
  }

  const measuredOn = input.measuredOn ?? localDateISO();
  const row = {
    profile_id: auth.user.id,
    measured_on: measuredOn,
    bodyweight: nullable(input.bodyweight),
    waist: nullable(input.waist),
    chest: nullable(input.chest),
    shoulders: nullable(input.shoulders),
    updated_at: new Date().toISOString(),
  };
  if (
    row.bodyweight == null &&
    row.waist == null &&
    row.chest == null &&
    row.shoulders == null
  ) {
    return { notice: "Enter at least one measurement." };
  }

  const { error } = await db
    .from("body_measurements")
    .upsert(row, { onConflict: "profile_id,measured_on" });
  if (error) return { notice: error.message };
  return { notice: null };
}

function toSample(row: MeasurementRow): BodyMeasurementSample {
  return {
    measuredOn: row.measured_on,
    bodyweight: asNullableNumber(row.bodyweight),
    bodyFatPct: asNullableNumber(row.body_fat_pct),
    neck: asNullableNumber(row.neck),
    shoulders: asNullableNumber(row.shoulders),
    chest: asNullableNumber(row.chest),
    waist: asNullableNumber(row.waist),
    leftArm: asNullableNumber(row.left_arm),
    rightArm: asNullableNumber(row.right_arm),
    leftThigh: asNullableNumber(row.left_thigh),
    rightThigh: asNullableNumber(row.right_thigh),
    leftCalf: asNullableNumber(row.left_calf),
    rightCalf: asNullableNumber(row.right_calf),
  };
}

function nullable(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return value;
}

function asNullableNumber(value: number | string | null): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
