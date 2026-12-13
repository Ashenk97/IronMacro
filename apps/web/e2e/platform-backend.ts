import type { Page, Route } from "@playwright/test";

import { dismissedWeeklyCheckIn, userId } from "./supabase-mock";

export const EXERCISES = [
  { id: 21, name: "Barbell Bench Press", primary_muscles: ["chest"] },
  { id: 22, name: "Barbell Row", primary_muscles: ["lats"] },
  { id: 23, name: "Back Squat", primary_muscles: ["quadriceps"] },
  { id: 24, name: "Overhead Press", primary_muscles: ["delts"] },
] as const;

export const SUPPLEMENTS = [
  { id: 1, slug: "multivitamin", name: "Multivitamin" },
  { id: 2, slug: "vitamin-d3", name: "Vitamin D3" },
  { id: 3, slug: "magnesium", name: "Magnesium" },
  { id: 4, slug: "fish-oil", name: "Fish oil" },
  { id: 5, slug: "ashwagandha", name: "Ashwagandha" },
  { id: 6, slug: "creatine", name: "Creatine" },
  { id: 7, slug: "pre-workout", name: "Pre-workout" },
] as const;

export interface ProfileState {
  completed_tours: string[];
  dashboard_layout: unknown;
  preferences: Record<string, unknown>;
}

export const profile: ProfileState = {
  completed_tours: ["web_core_v1"],
  dashboard_layout: null,
  preferences: {},
};

export const privateWrites: string[] = [];

let nextLogId = 80;

export function resetPlatformState(completed: string[] = ["web_core_v1"]): void {
  profile.completed_tours = [...completed];
  profile.dashboard_layout = null;
  profile.preferences = dismissedWeeklyCheckIn(localDay());
  privateWrites.length = 0;
  nextLogId = 80;
}

export function localDay(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export async function installPlatformRoutes(page: Page): Promise<void> {
  await page.route("http://127.0.0.1:54321/**", fulfillPlatform);
  await page.context().route("http://127.0.0.1:54321/**", fulfillPlatform);
}

async function fulfillPlatform(route: Route): Promise<void> {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname;
  if (request.method() === "OPTIONS") {
    await route.fallback();
    return;
  }

  if (path.endsWith("/rest/v1/profiles")) {
    await fulfillProfiles(route, request.method(), request.postDataJSON());
    return;
  }
  if (path.endsWith("/rest/v1/master_exercises") && request.method() === "GET") {
    await fulfillRows(route, filterExercises(url));
    return;
  }
  if (path.endsWith("/rest/v1/master_supplements") && request.method() === "GET") {
    await route.fulfill({ headers: jsonHeaders(request), json: filterSupplements(url) });
    return;
  }
  if (path.endsWith("/rest/v1/workout_logs")) {
    await fulfillWorkoutLogs(route, request.method(), request.postDataJSON());
    return;
  }
  if (path.endsWith("/rest/v1/workout_sets")) {
    await fulfillWorkoutSets(route, request.method(), request.postDataJSON());
    return;
  }
  if (
    (path.endsWith("/rest/v1/body_measurements") || path.endsWith("/rest/v1/meal_logs")) &&
    request.method() === "GET"
  ) {
    await route.fulfill({ headers: jsonHeaders(request), json: [] });
    return;
  }
  if (path.endsWith("/rest/v1/daily_supplements") && request.method() !== "GET") {
    noteWrite(request.method(), path);
    await route.fulfill({ status: 201, headers: jsonHeaders(request), json: request.postDataJSON() ?? {} });
    return;
  }

  await route.fallback();
}

async function fulfillProfiles(route: Route, method: string, body: unknown): Promise<void> {
  if (method === "PATCH" || method === "POST") {
    const patch = record(body);
    if (Array.isArray(patch.completed_tours)) profile.completed_tours = patch.completed_tours.map(String);
    if ("dashboard_layout" in patch) profile.dashboard_layout = patch.dashboard_layout;
    if (patch.preferences && typeof patch.preferences === "object") {
      profile.preferences = patch.preferences as Record<string, unknown>;
    }
    noteWrite(method, "/rest/v1/profiles");
  }
  const row = { id: userId, ...profile };
  const object = route.request().headers().accept?.includes("vnd.pgrst.object");
  await route.fulfill({
    status: method === "GET" ? 200 : 200,
    headers: jsonHeaders(route.request()),
    json: object ? row : [row],
  });
}

async function fulfillWorkoutLogs(route: Route, method: string, body: unknown): Promise<void> {
  if (method === "POST") {
    noteWrite(method, "/rest/v1/workout_logs");
    const created = { id: nextLogId, ...(record(body)) };
    nextLogId += 1;
    await route.fulfill({ status: 201, headers: jsonHeaders(route.request()), json: created });
    return;
  }
  await fulfillRows(route, [{ id: 7, profile_id: userId, performed_on: localDay() }]);
}

async function fulfillWorkoutSets(route: Route, method: string, body: unknown): Promise<void> {
  if (method !== "GET") {
    noteWrite(method, "/rest/v1/workout_sets");
    await route.fulfill({ status: 201, headers: jsonHeaders(route.request()), json: record(body) });
    return;
  }
  await route.fulfill({
    headers: jsonHeaders(route.request()),
    json: [
      {
        id: 1,
        workout_log_id: 7,
        master_exercise_id: 21,
        set_kind: "working",
        weight_kg: 80,
        reps: 8,
        set_number: 1,
        is_pr: true,
        pr_type: "weight",
        created_at: new Date().toISOString(),
        profile_id: userId,
      },
    ],
  });
}

function filterExercises(url: URL): typeof EXERCISES[number][] {
  const idFilter = url.searchParams.get("id") ?? "";
  const ids = readIdList(idFilter);
  const name = wildcard(url.searchParams.get("name"));
  return EXERCISES.filter((exercise) => {
    if (ids.length > 0 && !ids.includes(exercise.id)) return false;
    if (name && !exercise.name.toLowerCase().includes(name)) return false;
    return true;
  });
}

function filterSupplements(url: URL): typeof SUPPLEMENTS[number][] {
  const slug = url.searchParams.get("slug") ?? "";
  const one = slug.match(/^eq\.(.+)$/);
  if (one?.[1]) return SUPPLEMENTS.filter((item) => item.slug === decodeURIComponent(one[1]));
  const many = slug.match(/^in\.\((.*)\)$/);
  if (many?.[1]) {
    const wanted = new Set(many[1].split(",").map((item) => item.replaceAll('"', "")));
    return SUPPLEMENTS.filter((item) => wanted.has(item.slug));
  }
  return [...SUPPLEMENTS];
}

function readIdList(filter: string): number[] {
  const many = filter.match(/^in\.\(([^)]*)\)$/);
  if (many?.[1]) return many[1].split(",").map(Number).filter(Number.isInteger);
  const one = filter.match(/^eq\.(\d+)$/);
  return one?.[1] ? [Number(one[1])] : [];
}

function wildcard(filter: string | null): string {
  if (!filter) return "";
  return filter
    .replace(/^ilike\./i, "")
    .replaceAll("*", "")
    .replaceAll("%", "")
    .trim()
    .toLowerCase();
}

async function fulfillRows(route: Route, rows: readonly unknown[]): Promise<void> {
  const object = route.request().headers().accept?.includes("vnd.pgrst.object") ?? false;
  if (!object) {
    await route.fulfill({ headers: jsonHeaders(route.request()), json: [...rows] });
    return;
  }
  if (rows.length !== 1) {
    await route.fulfill({
      status: 406,
      headers: jsonHeaders(route.request()),
      json: { code: "PGRST116", message: "Cannot coerce the result to a single JSON object", details: null },
    });
    return;
  }
  await route.fulfill({ headers: jsonHeaders(route.request()), json: rows[0] });
}

function noteWrite(method: string, path: string): void {
  privateWrites.push(`${method} ${path}`);
}

function record(body: unknown): Record<string, unknown> {
  const row = Array.isArray(body) ? body[0] : body;
  return row && typeof row === "object" ? (row as Record<string, unknown>) : {};
}

function jsonHeaders(request: { headers(): Record<string, string> }): Record<string, string> {
  return {
    "access-control-allow-origin": request.headers().origin ?? "*",
    "access-control-allow-headers": "*",
    "access-control-expose-headers": "content-range",
    "content-type": "application/json",
    "content-range": "0-0/1",
  };
}
