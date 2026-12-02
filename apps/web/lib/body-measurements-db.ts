"use client";

import {
  isSupabaseConfigured,
  type BodyMeasurementSample,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";
import { localDateISO } from "@/lib/nutrition";

export interface BodyMeasurementWrite {
  measuredOn?: string;
  bodyweight?: number | null;
  bodyFatPct?: number | null;
  neck?: number | null;
  shoulders?: number | null;
  chest?: number | null;
  waist?: number | null;
  leftArm?: number | null;
  rightArm?: number | null;
  leftThigh?: number | null;
  rightThigh?: number | null;
  leftCalf?: number | null;
  rightCalf?: number | null;
  notes?: string | null;
}

interface QueryError {
  message: string;
  name?: string;
}

interface BodyTables {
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
          limit(count: number): PromiseLike<{
            data: MeasurementRow[] | null;
            error: QueryError | null;
          }>;
        };
      };
    };
    upsert(
      values: Record<string, unknown>,
      options: { onConflict: string },
    ): PromiseLike<{ error: QueryError | null }>;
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
  configured: boolean;
  signedIn: boolean;
  notice: string | null;
}> {
  if (!configured()) {
    return {
      samples: [],
      configured: false,
      signedIn: false,
      notice: "Supabase is not configured, so physique metrics cannot load.",
    };
  }

  try {
    const db = createClient() as unknown as BodyTables;
    const { data: auth, error: authError } = await db.auth.getUser();
    if (!auth.user) {
      if (authError && authError.name !== "AuthSessionMissingError") {
        throw new Error(authError.message);
      }
      return {
        samples: [],
        configured: true,
        signedIn: false,
        notice: "Sign in to load physique check-ins.",
      };
    }

    const { data, error } = await db
      .from("body_measurements")
      .select(
        "measured_on,bodyweight,body_fat_pct,neck,shoulders,chest,waist,left_arm,right_arm,left_thigh,right_thigh,left_calf,right_calf",
      )
      .eq("profile_id", auth.user.id)
      .order("measured_on", { ascending: true })
      .limit(limit);
    if (error) throw new Error(error.message);

    return {
      samples: (data ?? []).map(toSample),
      configured: true,
      signedIn: true,
      notice: (data ?? []).length === 0 ? "No check-ins yet. Log one below." : null,
    };
  } catch (error) {
    return {
      samples: [],
      configured: true,
      signedIn: false,
      notice: error instanceof Error ? error.message : "Could not load body measurements.",
    };
  }
}

export async function upsertBodyMeasurement(
  input: BodyMeasurementWrite,
): Promise<{ notice: string | null }> {
  if (!configured()) {
    return { notice: "Supabase is not configured." };
  }

  try {
    const db = createClient() as unknown as BodyTables;
    const { data: auth, error: authError } = await db.auth.getUser();
    if (!auth.user) {
      if (authError && authError.name !== "AuthSessionMissingError") {
        throw new Error(authError.message);
      }
      return { notice: "Sign in to save a check-in." };
    }

    const measuredOn = input.measuredOn ?? localDateISO();
    const row = {
      profile_id: auth.user.id,
      measured_on: measuredOn,
      bodyweight: nullable(input.bodyweight),
      body_fat_pct: nullable(input.bodyFatPct),
      neck: nullable(input.neck),
      shoulders: nullable(input.shoulders),
      chest: nullable(input.chest),
      waist: nullable(input.waist),
      left_arm: nullable(input.leftArm),
      right_arm: nullable(input.rightArm),
      left_thigh: nullable(input.leftThigh),
      right_thigh: nullable(input.rightThigh),
      left_calf: nullable(input.leftCalf),
      right_calf: nullable(input.rightCalf),
      notes: input.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const hasValue = [
      row.bodyweight,
      row.body_fat_pct,
      row.neck,
      row.shoulders,
      row.chest,
      row.waist,
      row.left_arm,
      row.right_arm,
      row.left_thigh,
      row.right_thigh,
      row.left_calf,
      row.right_calf,
    ].some((value) => value != null);
    if (!hasValue) return { notice: "Enter at least one measurement." };

    const { error } = await db
      .from("body_measurements")
      .upsert(row, { onConflict: "profile_id,measured_on" });
    if (error) throw new Error(error.message);
    return { notice: null };
  } catch (error) {
    return {
      notice: error instanceof Error ? error.message : "Could not save that check-in.",
    };
  }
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
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
