"use client";

import {
  DEFAULT_DASHBOARD_LAYOUT,
  parseDashboardLayout,
  type DashboardLayout,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@ironmacro/db";

const LOCAL_KEY = "ironmacro.dashboard_layout";

interface QueryError {
  message: string;
  name?: string;
}

interface ProfileLayoutTables {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  from(table: "profiles"): {
    select(columns: string): {
      eq(column: string, value: string): {
        maybeSingle(): PromiseLike<{
          data: { dashboard_layout: unknown } | null;
          error: QueryError | null;
        }>;
      };
    };
    update(values: { dashboard_layout: DashboardLayout }): {
      eq(column: string, value: string): PromiseLike<{ error: QueryError | null }>;
    };
  };
}

export interface DashboardLayoutLoadResult {
  layout: DashboardLayout;
  signedIn: boolean;
  configured: boolean;
  notice: string | null;
}

export async function loadDashboardLayout(): Promise<DashboardLayoutLoadResult> {
  const local = readLocalLayout();
  if (!configured()) {
    return {
      layout: local,
      signedIn: false,
      configured: false,
      notice: null,
    };
  }

  try {
    const db = createClient() as unknown as ProfileLayoutTables;
    const { data: auth, error: authError } = await db.auth.getUser();
    if (!auth.user) {
      if (authError && authError.name !== "AuthSessionMissingError") {
        throw new Error(authError.message);
      }
      return { layout: local, signedIn: false, configured: true, notice: null };
    }

    const { data, error } = await db
      .from("profiles")
      .select("dashboard_layout")
      .eq("id", auth.user.id)
      .maybeSingle();
    if (error) throw new Error(error.message);

    const layout = parseDashboardLayout(data?.dashboard_layout);
    writeLocalLayout(layout);
    return { layout, signedIn: true, configured: true, notice: null };
  } catch (error) {
    return {
      layout: local,
      signedIn: false,
      configured: true,
      notice: error instanceof Error ? error.message : "Could not load dashboard layout.",
    };
  }
}

export async function saveDashboardLayout(layout: DashboardLayout): Promise<{ notice: string | null }> {
  writeLocalLayout(layout);
  if (!configured()) return { notice: null };

  try {
    const db = createClient() as unknown as ProfileLayoutTables;
    const { data: auth, error: authError } = await db.auth.getUser();
    if (!auth.user) {
      if (authError && authError.name !== "AuthSessionMissingError") {
        throw new Error(authError.message);
      }
      return { notice: null };
    }

    const { error } = await db
      .from("profiles")
      .update({ dashboard_layout: layout })
      .eq("id", auth.user.id);
    if (error) throw new Error(error.message);
    return { notice: null };
  } catch (error) {
    return {
      notice: error instanceof Error ? error.message : "Could not save dashboard layout.",
    };
  }
}

function readLocalLayout(): DashboardLayout {
  if (typeof window === "undefined") return cloneDefault();
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return cloneDefault();
    return parseDashboardLayout(JSON.parse(raw) as unknown);
  } catch {
    return cloneDefault();
  }
}

function writeLocalLayout(layout: DashboardLayout): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(layout));
  } catch {
    // Ignore quota / private mode failures.
  }
}

function cloneDefault(): DashboardLayout {
  return parseDashboardLayout(DEFAULT_DASHBOARD_LAYOUT);
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
