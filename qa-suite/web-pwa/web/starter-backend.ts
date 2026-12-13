import type { Page, Route } from "@playwright/test";

import { qaSupabaseUrl, qaUserId } from "../origin.ts";

const EXERCISES = [
  "Incline Dumbbell Press",
  "Dumbbell Overhead Press",
  "Cable Chest Fly",
  "Barbell Front Raise",
  "Overhead Cable Tricep Extension",
  "One-Arm Dumbbell Row",
  "Wide-Grip Lat Pulldown",
  "Seated Cable Row",
  "Face Pull",
  "Incline Dumbbell Curl",
  "Barbell Back Squat",
  "Romanian Deadlift",
  "Leg Extension",
  "Seated Leg Curl",
  "Standing Calf Raise",
].map((name, index) => ({ id: index + 1, name }));

const FOODS = [
  ["Rolled Oats", "g"],
  ["Whole Milk", "ml"],
  ["Greek Yogurt", "g"],
  ["Chia Seeds", "g"],
  ["Flax Seeds", "g"],
  ["Peanut Butter", "g"],
  ["Honey", "g"],
].map(([name, unit], index) => ({
  id: 101 + index,
  name,
  serving_size: 100,
  serving_unit: unit,
  calories_kcal: 100,
  protein_g: 10,
  carbs_g: 10,
  fat_g: 2,
  fiber_g: 1,
}));

export interface StarterLibrary {
  templates: Record<string, unknown>[];
  recipes: Record<string, unknown>[];
  logs: Record<string, unknown>[];
  sets: Record<string, unknown>[];
  templateInserts: number;
  recipeInserts: number;
  templateUpdates: number;
  recipeUpdates: number;
}

export function createStarterLibrary(): StarterLibrary {
  return {
    templates: [],
    recipes: [],
    logs: [],
    sets: [],
    templateInserts: 0,
    recipeInserts: 0,
    templateUpdates: 0,
    recipeUpdates: 0,
  };
}

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
  "access-control-expose-headers": "content-range",
  "content-type": "application/json",
};

export async function installStarterBackend(page: Page, library: StarterLibrary): Promise<void> {
  let completedTours: string[] = [];
  const handle = (route: Route) => fulfill(route, library, () => completedTours, (next) => {
    completedTours = next;
  });
  await page.route(`${qaSupabaseUrl}/**`, handle);
  await page.context().route(`${qaSupabaseUrl}/**`, handle);
}

async function fulfill(
  route: Route,
  library: StarterLibrary,
  readTours: () => string[],
  writeTours: (tours: string[]) => void,
): Promise<void> {
  const request = route.request();
  if (request.method() === "OPTIONS") {
    await route.fulfill({ status: 204, headers: cors });
    return;
  }
  const url = new URL(request.url());
  const path = url.pathname;

  if (path.endsWith("/auth/v1/token")) {
    await route.fulfill({
      headers: cors,
      json: {
        access_token: "qa-access-token",
        refresh_token: "qa-refresh-token",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: 2_000_000_000,
        user: { id: qaUserId, aud: "authenticated", role: "authenticated", email: "alex@example.com" },
      },
    });
    return;
  }

  if (path.endsWith("/auth/v1/user")) {
    await route.fulfill({
      headers: cors,
      json: { id: qaUserId, aud: "authenticated", role: "authenticated", email: "alex@example.com" },
    });
    return;
  }

  if (path.endsWith("/rest/v1/profiles")) {
    if (request.method() === "PATCH" || request.method() === "POST") {
      const body = record(request.postDataJSON());
      if (Array.isArray(body.completed_tours)) writeTours(body.completed_tours.map(String));
    }
    await sendRows(route, [{
      id: qaUserId,
      completed_tours: readTours(),
      dashboard_layout: null,
      preferences: dismissedWeeklyCheckIn(),
    }]);
    return;
  }

  if (path.endsWith("/rest/v1/master_exercises") && request.method() === "GET") {
    await sendRows(route, limited(EXERCISES.filter((row) => matchesRow(row, url)), url));
    return;
  }

  if (path.endsWith("/rest/v1/master_foods") && request.method() === "GET") {
    await sendRows(route, limited(FOODS.filter((row) => matchesRow(row, url)), url));
    return;
  }

  if (path.endsWith("/rest/v1/workout_templates")) {
    await sendOwned(route, library, "templates");
    return;
  }

  if (path.endsWith("/rest/v1/user_recipes")) {
    await sendOwned(route, library, "recipes");
    return;
  }

  if (path.endsWith("/rest/v1/workout_logs")) {
    await sendStored(route, library.logs);
    return;
  }

  if (path.endsWith("/rest/v1/workout_sets")) {
    await sendStored(route, library.sets);
    return;
  }

  if (request.method() === "GET" || request.method() === "HEAD") {
    await route.fulfill({ headers: cors, json: [] });
    return;
  }
  await route.fulfill({ status: 201, headers: cors, json: {} });
}

async function sendOwned(
  route: Route,
  library: StarterLibrary,
  kind: "templates" | "recipes",
): Promise<void> {
  const request = route.request();
  const url = new URL(request.url());
  const rows = library[kind];
  if (request.method() === "POST") {
    const body = record(request.postDataJSON());
    const row = { id: rows.length + 1, is_starter_template: false, ...body };
    rows.push(row);
    if (kind === "templates") library.templateInserts += 1;
    else library.recipeInserts += 1;
    await route.fulfill({ status: 201, headers: cors, json: row });
    return;
  }
  if (request.method() === "PATCH") {
    const body = record(request.postDataJSON());
    const id = numberFilter(url.searchParams.get("id"));
    const target = rows.find((row) => row.id === id) ?? rows[0];
    if (target) Object.assign(target, body);
    if (kind === "templates") library.templateUpdates += 1;
    else library.recipeUpdates += 1;
    await sendRows(route, target ? [target] : []);
    return;
  }
  if (request.method() === "DELETE") {
    await removeMatching(route, rows, url);
    return;
  }
  if (request.method() === "HEAD") {
    await sendCount(route, rows.filter((row) => matchesRow(row, url)).length);
    return;
  }

  await sendRows(route, limited(rows.filter((row) => matchesRow(row, url)), url));
}

async function sendStored(route: Route, rows: Record<string, unknown>[]): Promise<void> {
  const request = route.request();
  const url = new URL(request.url());
  if (request.method() === "POST") {
    const row = { id: rows.length + 1, ...record(request.postDataJSON()) };
    rows.push(row);
    await route.fulfill({ status: 201, headers: cors, json: row });
    return;
  }
  if (request.method() === "DELETE") {
    await removeMatching(route, rows, url);
    return;
  }
  if (request.method() === "HEAD") {
    await sendCount(route, rows.filter((row) => matchesRow(row, url)).length);
    return;
  }
  await sendRows(route, limited(rows.filter((row) => matchesRow(row, url)), url));
}

async function removeMatching(route: Route, rows: Record<string, unknown>[], url: URL): Promise<void> {
  const kept = rows.filter((row) => !matchesRow(row, url));
  const removed = rows.length - kept.length;
  rows.splice(0, rows.length, ...kept);
  await route.fulfill({
    status: 200,
    headers: { ...cors, "content-range": `*/${removed}` },
    json: [],
  });
}

async function sendCount(route: Route, total: number): Promise<void> {
  await route.fulfill({
    status: 200,
    headers: { ...cors, "content-range": `*/${total}` },
  });
}

function matchesRow(row: object, url: URL): boolean {
  const record = row as Record<string, unknown>;
  const filters = new Map<string, string[]>();
  for (const [key, value] of url.searchParams.entries()) {
    if (key === "select" || key === "order" || key === "limit" || key === "offset") continue;
    const current = filters.get(key) ?? [];
    current.push(value);
    filters.set(key, current);
  }
  for (const [key, values] of filters) {
    if (key === "search_vector") {
      const haystack = String(record.name ?? "").toLowerCase();
      const words = values.flatMap(searchWords);
      if (words.length > 0 && !words.every((word) => haystack.includes(word))) return false;
      continue;
    }
    if (!values.every((value) => matchesFilter(record[key], value))) return false;
  }
  return true;
}

function matchesFilter(left: unknown, filter: string): boolean {
  if (filter.startsWith("eq.")) return same(left, filter.slice(3));
  if (filter.startsWith("ilike.")) return ilike(String(left ?? ""), filter.slice(6));
  if (filter.startsWith("in.(") && filter.endsWith(")")) {
    return listed(filter).some((item) => same(left, item));
  }
  return true;
}

function same(left: unknown, raw: string): boolean {
  const right = raw.replace(/^"|"$/g, "");
  if (typeof left === "boolean") return String(left) === right;
  if (typeof left === "number") return String(left) === right;
  return String(left ?? "").toLowerCase() === right.toLowerCase();
}

function ilike(value: string, pattern: string): boolean {
  const source = pattern
    .replaceAll("*", "%")
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replaceAll("%", ".*");
  return new RegExp(`^${source}$`, "i").test(value);
}

function searchWords(filter: string): string[] {
  return filter
    .replace(/^[a-z]*fts(?:\([^)]*\))?\.?/i, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1);
}

function limited<T>(rows: readonly T[], url: URL): T[] {
  const limit = Number(url.searchParams.get("limit") ?? "");
  if (Number.isInteger(limit) && limit > 0) return rows.slice(0, limit);
  return [...rows];
}

async function sendRows(route: Route, rows: readonly unknown[]): Promise<void> {
  const single = route.request().headers().accept?.includes("vnd.pgrst.object") ?? false;
  if (!single) {
    await route.fulfill({ headers: cors, json: [...rows] });
    return;
  }
  if (rows.length !== 1) {
    await route.fulfill({
      status: 406,
      headers: cors,
      json: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" },
    });
    return;
  }
  await route.fulfill({ headers: cors, json: rows[0] });
}

function dismissedWeeklyCheckIn(): Record<string, unknown> {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return {
    weeklyCheckIn: {
      weekOf: `${now.getFullYear()}-${month}-${day}`,
      source: "dismiss",
      resolvedAt: "2026-01-01T00:00:00.000Z",
    },
  };
}

function listed(filter: string | null): string[] {
  if (!filter) return [];
  if (filter.startsWith("in.(") && filter.endsWith(")")) {
    return filter
      .slice(4, -1)
      .split(",")
      .map((part) => part.trim().replace(/^"|"$/g, ""))
      .filter((part) => part.length > 0);
  }
  const one = exact(filter);
  return one ? [one] : [];
}

function exact(filter: string | null): string {
  if (!filter?.startsWith("eq.")) return "";
  return filter.slice(3).replace(/^"|"$/g, "");
}

function numberFilter(filter: string | null): number {
  const value = exact(filter);
  return Number(value);
}

function record(value: unknown): Record<string, unknown> {
  if (Array.isArray(value)) return record(value[0]);
  if (!value || typeof value !== "object") return {};
  return value as Record<string, unknown>;
}
