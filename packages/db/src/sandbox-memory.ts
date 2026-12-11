import { remoteIsNewer } from "./last-write-wins.ts";

export const SANDBOX_PROFILE_ID = "00000000-0000-4000-8000-0000000000a1";

const OWNED_TABLES = new Set([
  "workout_logs",
  "workout_sets",
  "meal_logs",
  "daily_supplements",
  "user_default_supplements",
  "user_stack_settings",
]);

const CATALOG_TABLES = new Set(["master_foods", "master_exercises", "master_supplements"]);

export type SandboxRow = Record<string, unknown>;

interface MemoryState {
  tables: Map<string, SandboxRow[]>;
  sequences: Map<string, number>;
  shadowed: Set<string>;
  profileId: string;
}

let memory: MemoryState = emptyMemory();

export function sandboxOwns(table: string): boolean {
  return OWNED_TABLES.has(table) || memory.shadowed.has(table);
}

export function sandboxCatalog(table: string): boolean {
  return CATALOG_TABLES.has(table);
}

export function resetSandboxMemory(now = new Date()): void {
  memory = emptyMemory();
  const day = localDay(now);
  const stamp = now.toISOString();
  const profile = SANDBOX_PROFILE_ID;

  put("master_exercises", [
    exercise(9101, "barbell-bench-press", "Barbell Bench Press", ["chest"], stamp),
    exercise(9102, "overhead-press", "Overhead Press", ["deltoids"], stamp),
    exercise(9103, "incline-dumbbell-press", "Incline Dumbbell Press", ["chest"], stamp),
  ]);
  put("master_foods", [oats(stamp)]);
  put("master_supplements", [
    supplement(9701, "multivitamin", "Multivitamin", stamp),
    supplement(9702, "vitamin-d3", "Vitamin D3", stamp),
    supplement(9703, "magnesium", "Magnesium", stamp),
    supplement(9704, "fish-oil", "Fish oil", stamp),
    supplement(9705, "ashwagandha", "Ashwagandha", stamp),
    supplement(9706, "creatine", "Creatine", stamp),
    supplement(9707, "pre-workout", "Pre-workout", stamp),
  ]);
  put("workout_logs", [
    {
      id: 9801,
      profile_id: profile,
      performed_on: day,
      started_at: stamp,
      ended_at: null,
      title: "Push",
      notes: null,
      created_at: stamp,
      updated_at: stamp,
    },
  ]);
  put("workout_sets", [
    setRow(9901, 9101, 1, 80, 8, stamp, profile),
    setRow(9902, 9101, 2, 80, 8, stamp, profile),
    setRow(9903, 9101, 3, 80, 6, stamp, profile),
    setRow(9904, 9102, 1, 42.5, 6, stamp, profile),
    setRow(9905, 9103, 1, 30, 10, stamp, profile),
  ]);
  put(
    "meal_logs",
    [9601, 9602, 9603, 9604, 9605].map((id) => oatJar(id, day, stamp, profile)),
  );
  const daily = [9701, 9702, 9703, 9704, 9705, 9706];
  put(
    "daily_supplements",
    daily.map((supplementId, index) => ({
      id: 9401 + index,
      profile_id: profile,
      supplement_id: supplementId,
      taken_on: day,
      servings: 1,
      taken: true,
      notes: null,
      created_at: stamp,
      updated_at: stamp,
    })),
  );
  put(
    "user_default_supplements",
    daily.map((supplementId) => ({
      profile_id: profile,
      supplement_id: supplementId,
      created_at: stamp,
    })),
  );
  put("user_stack_settings", [{ profile_id: profile, updated_at: stamp }]);
  memory.sequences.set("workout_sets", 9905);
  memory.sequences.set("workout_logs", 9801);
  memory.sequences.set("meal_logs", 9605);
  memory.sequences.set("daily_supplements", 9406);
}

export function clearSandboxMemory(): void {
  memory = emptyMemory();
}

export function adoptSandboxProfile(profileId: string): void {
  if (!profileId || profileId === memory.profileId) return;
  const previous = memory.profileId;
  for (const rows of memory.tables.values()) {
    for (const row of rows) {
      if (row.profile_id === previous) row.profile_id = profileId;
    }
  }
  memory.profileId = profileId;
}

export function readSandboxRows(table: string): readonly SandboxRow[] {
  return memory.tables.get(table) ?? [];
}

export interface SandboxQuery {
  rows: SandboxRow[];
  status: number;
  single: boolean;
}

export function querySandbox(table: string, url: URL, headers: Headers): SandboxQuery {
  const single = wantsObject(headers);
  const rows = project(orderRows(filterRows(rowsOf(table), url), url), url);
  const window = pageWindow(url, headers);
  const paged = rows.slice(window.offset, window.offset + window.limit);
  if (single && paged.length !== 1) return { rows: paged, status: 406, single: true };
  return { rows: paged, status: 200, single };
}

export interface SandboxMutation {
  rows: SandboxRow[];
  status: number;
  single: boolean;
  minimal: boolean;
}

export function mutateSandbox(
  table: string,
  method: string,
  url: URL,
  body: string | null,
  headers: Headers,
): SandboxMutation {
  const verb = method.toUpperCase();
  const single = wantsObject(headers);
  const minimal = prefer(headers).includes("return=minimal");
  const incoming = parseBody(body);
  noteProfiles(incoming);

  if (verb === "POST") {
    const preferHeader = prefer(headers);
    const conflict = url.searchParams.get("on_conflict");
    const merged = preferHeader.includes("resolution=merge-duplicates") && conflict;
    const stored = incoming.map((row) =>
      merged ? upsertRow(table, row, conflict.split(",").map((part) => part.trim())) : insertRow(table, row),
    );
    return finish(table, stored, 201, single, minimal);
  }

  if (verb === "PATCH") {
    const patch = incoming[0] ?? {};
    const targets = filterRows(rowsOf(table), url);
    for (const row of targets) applyIncoming(row, patch);
    return finish(table, targets, 200, single, minimal);
  }

  if (verb === "DELETE") {
    const targets = filterRows(rowsOf(table), url);
    const removed = new Set(targets);
    memory.tables.set(
      table,
      rowsOf(table).filter((row) => !removed.has(row)),
    );
    return finish(table, targets, 200, single, minimal);
  }

  return { rows: [], status: 405, single, minimal };
}

export function shadowSandboxTable(table: string, rows: SandboxRow[]): void {
  memory.tables.set(table, rows.map((row) => ({ ...row })));
  memory.shadowed.add(table);
}

export function sandboxTodaySets(day: string): SandboxRow[] {
  const logs = new Set(
    rowsOf("workout_logs")
      .filter((row) => row.performed_on === day)
      .map((row) => row.id),
  );
  return rowsOf("workout_sets").filter((row) => logs.has(row.workout_log_id));
}

export function sandboxExerciseName(id: number): string {
  const exercise = rowsOf("master_exercises").find((row) => Number(row.id) === id);
  return typeof exercise?.name === "string" ? exercise.name : "Exercise";
}

export function sandboxAddSet(input: {
  exerciseId: number;
  exerciseName: string;
  weightKg: number;
  reps: number;
  day: string;
  setKind?: string;
}): SandboxRow {
  let log = rowsOf("workout_logs").find((row) => row.performed_on === input.day);
  if (!log) {
    log = insertRow("workout_logs", {
      profile_id: memory.profileId,
      performed_on: input.day,
      started_at: new Date().toISOString(),
      title: "Push",
    });
  }
  if (!rowsOf("master_exercises").some((row) => Number(row.id) === input.exerciseId)) {
    insertRow("master_exercises", {
      id: input.exerciseId,
      slug: `exercise-${input.exerciseId}`,
      name: input.exerciseName,
      primary_muscles: [],
      secondary_muscles: [],
      aliases: [],
    });
  }
  const setNumber =
    rowsOf("workout_sets").filter(
      (row) => row.workout_log_id === log.id && Number(row.master_exercise_id) === input.exerciseId,
    ).length + 1;
  return insertRow("workout_sets", {
    profile_id: memory.profileId,
    workout_log_id: log.id,
    master_exercise_id: input.exerciseId,
    set_number: setNumber,
    set_kind: input.setKind === "dropset" ? "dropset" : "working",
    weight_kg: input.weightKg,
    reps: input.reps,
    is_pr: false,
    pr_type: null,
    tonnage_kg: input.weightKg * input.reps,
  });
}

export function sandboxRemoveSet(id: number): void {
  memory.tables.set(
    "workout_sets",
    rowsOf("workout_sets").filter((row) => Number(row.id) !== id),
  );
}

export function sandboxTakenSlugs(day: string): string[] {
  const byId = new Map(rowsOf("master_supplements").map((row) => [Number(row.id), row.slug]));
  return rowsOf("daily_supplements")
    .filter((row) => row.taken_on === day && row.taken !== false)
    .map((row) => byId.get(Number(row.supplement_id)))
    .filter((slug): slug is string => typeof slug === "string");
}

export function sandboxReplaceTaken(day: string, slugs: readonly string[]): void {
  const bySlug = new Map(rowsOf("master_supplements").map((row) => [row.slug, Number(row.id)]));
  const kept = rowsOf("daily_supplements").filter((row) => row.taken_on !== day);
  const stamp = new Date().toISOString();
  const next = slugs.flatMap((slug) => {
    const supplementId = bySlug.get(slug);
    if (supplementId == null) return [];
    return [
      insertRow("daily_supplements", {
        profile_id: memory.profileId,
        supplement_id: supplementId,
        taken_on: day,
        servings: 1,
        taken: true,
        created_at: stamp,
        updated_at: stamp,
      }),
    ];
  });
  memory.tables.set("daily_supplements", [...kept, ...next]);
}

function finish(
  table: string,
  rows: SandboxRow[],
  status: number,
  single: boolean,
  minimal: boolean,
): SandboxMutation {
  if (!CATALOG_TABLES.has(table)) memory.shadowed.add(table);
  const projected = rows.map((row) => ({ ...row }));
  if (single && projected.length !== 1) return { rows: projected, status: 406, single, minimal };
  return { rows: projected, status, single, minimal };
}

function upsertRow(table: string, patch: SandboxRow, keys: string[]): SandboxRow {
  const found = rowsOf(table).find((row) => keys.every((key) => same(row[key], patch[key])));
  if (!found) return insertRow(table, patch);
  applyIncoming(found, patch);
  return found;
}

function applyIncoming(row: SandboxRow, patch: SandboxRow): void {
  const incoming = typeof patch.updated_at === "string" ? patch.updated_at : null;
  const local = typeof row.updated_at === "string" ? row.updated_at : null;
  if (incoming && !remoteIsNewer(incoming, local)) return;
  Object.assign(row, patch, { updated_at: incoming ?? new Date().toISOString() });
}

function insertRow(table: string, patch: SandboxRow): SandboxRow {
  const stamp = new Date().toISOString();
  const row: SandboxRow = { ...patch };
  if (row.id == null && table !== "user_default_supplements" && table !== "user_stack_settings") {
    row.id = nextId(table);
  }
  if (row.created_at == null) row.created_at = stamp;
  if (row.updated_at == null) row.updated_at = stamp;
  if (row.profile_id == null && OWNED_TABLES.has(table)) row.profile_id = memory.profileId;
  enrichMeal(row, table);
  const rows = rowsOf(table);
  rows.push(row);
  memory.tables.set(table, rows);
  return row;
}

function enrichMeal(row: SandboxRow, table: string): void {
  if (table !== "meal_logs" || row.calories_kcal != null) return;
  const food = rowsOf("master_foods").find((item) => same(item.id, row.food_id));
  const servings = Number(row.servings ?? 1);
  if (!food) {
    row.calories_kcal = 0;
    row.protein_g = 0;
    row.carbs_g = 0;
    row.fat_g = 0;
    row.fiber_g = 0;
    return;
  }
  row.calories_kcal = Number(food.calories_kcal) * servings;
  row.protein_g = Number(food.protein_g) * servings;
  row.carbs_g = Number(food.carbs_g) * servings;
  row.fat_g = Number(food.fat_g) * servings;
  row.fiber_g = Number(food.fiber_g ?? 0) * servings;
}

function nextId(table: string): number {
  const current = memory.sequences.get(table) ?? 0;
  const next = current + 1;
  memory.sequences.set(table, next);
  return next;
}

function filterRows(rows: readonly SandboxRow[], url: URL): SandboxRow[] {
  const filters = [...url.searchParams.entries()].filter(([key]) => !RESERVED.has(key));
  return rows.filter((row) => filters.every(([key, expr]) => matches(row[key], expr)));
}

function orderRows(rows: SandboxRow[], url: URL): SandboxRow[] {
  const order = url.searchParams.get("order");
  if (!order) return [...rows];
  const keys = order.split(",").map((part) => {
    const [column, direction] = part.split(".");
    return { column, descending: direction === "desc" };
  });
  return [...rows].sort((left, right) => {
    for (const key of keys) {
      const compared = compare(left[key.column], right[key.column]);
      if (compared !== 0) return key.descending ? -compared : compared;
    }
    return 0;
  });
}

function project(rows: SandboxRow[], url: URL): SandboxRow[] {
  const select = url.searchParams.get("select");
  if (!select || select === "*") return rows.map((row) => ({ ...row }));
  const columns = select.split(",").map((column) => column.trim()).filter((column) => column && !column.includes("("));
  return rows.map((row) => {
    const next: SandboxRow = {};
    for (const column of columns) next[column] = row[column];
    return next;
  });
}

function pageWindow(url: URL, headers: Headers): { offset: number; limit: number } {
  const range = headers.get("range");
  if (range) {
    const [start, end] = range.split("-").map((part) => Number(part));
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      return { offset: start, limit: end - start + 1 };
    }
  }
  const offset = Number(url.searchParams.get("offset") ?? 0);
  const limit = Number(url.searchParams.get("limit") ?? 1000);
  return {
    offset: Number.isFinite(offset) ? offset : 0,
    limit: Number.isFinite(limit) ? limit : 1000,
  };
}

function matches(value: unknown, expr: string): boolean {
  if (expr.startsWith("not.")) return !matches(value, expr.slice(4));
  const dot = expr.indexOf(".");
  if (dot <= 0) return false;
  const op = expr.slice(0, dot);
  const raw = expr.slice(dot + 1);
  if (op === "eq") return same(value, literal(raw));
  if (op === "neq") return !same(value, literal(raw));
  if (op === "gt") return compare(value, literal(raw)) > 0;
  if (op === "gte") return compare(value, literal(raw)) >= 0;
  if (op === "lt") return compare(value, literal(raw)) < 0;
  if (op === "lte") return compare(value, literal(raw)) <= 0;
  if (op === "is") return raw === "null" ? value == null : same(value, literal(raw));
  if (op === "in") return list(raw).some((item) => same(value, item));
  if (op === "ilike") return String(value ?? "").toLowerCase().includes(likeNeedle(raw));
  if (op === "like") return String(value ?? "").includes(likeNeedle(raw));
  return false;
}

function likeNeedle(raw: string): string {
  return raw.replaceAll("%", "").replaceAll("*", "").toLowerCase();
}

function list(raw: string): unknown[] {
  const inner = raw.startsWith("(") && raw.endsWith(")") ? raw.slice(1, -1) : raw;
  if (!inner) return [];
  return inner.split(",").map((part) => literal(part.trim()));
}

function literal(raw: string): unknown {
  if (raw === "null") return null;
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw.startsWith('"') && raw.endsWith('"')) return raw.slice(1, -1);
  const numeric = Number(raw);
  if (raw !== "" && Number.isFinite(numeric) && String(numeric) === raw) return numeric;
  return raw;
}

function same(left: unknown, right: unknown): boolean {
  if (left == null || right == null) return left == null && right == null;
  if (typeof left === "number" || typeof right === "number") return Number(left) === Number(right);
  return String(left) === String(right);
}

function compare(left: unknown, right: unknown): number {
  if (typeof left === "number" || typeof right === "number") return Number(left) - Number(right);
  return String(left ?? "").localeCompare(String(right ?? ""));
}

function wantsObject(headers: Headers): boolean {
  return (headers.get("accept") ?? "").includes("application/vnd.pgrst.object+json");
}

function prefer(headers: Headers): string {
  return headers.get("prefer") ?? "";
}

function parseBody(body: string | null): SandboxRow[] {
  if (!body) return [];
  const parsed = JSON.parse(body) as unknown;
  if (Array.isArray(parsed)) return parsed.filter(isRow);
  return isRow(parsed) ? [parsed] : [];
}

function isRow(value: unknown): value is SandboxRow {
  return typeof value === "object" && value != null && !Array.isArray(value);
}

function noteProfiles(rows: readonly SandboxRow[]): void {
  for (const row of rows) {
    if (typeof row.profile_id === "string") adoptSandboxProfile(row.profile_id);
  }
}

function rowsOf(table: string): SandboxRow[] {
  const existing = memory.tables.get(table);
  if (existing) return existing;
  const created: SandboxRow[] = [];
  memory.tables.set(table, created);
  return created;
}

function put(table: string, rows: SandboxRow[]): void {
  memory.tables.set(table, rows);
}

function emptyMemory(): MemoryState {
  return {
    tables: new Map(),
    sequences: new Map(),
    shadowed: new Set(),
    profileId: SANDBOX_PROFILE_ID,
  };
}

function localDay(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function exercise(id: number, slug: string, name: string, muscles: string[], stamp: string): SandboxRow {
  return {
    id,
    slug,
    name,
    aliases: [],
    primary_muscles: muscles,
    secondary_muscles: [],
    equipment: "barbell",
    is_unilateral: false,
    default_rep_min: 6,
    default_rep_max: 12,
    description: null,
    instructions: null,
    mechanic: null,
    movement_pattern: "push",
    gif_url: null,
    created_at: stamp,
    updated_at: stamp,
  };
}

function oats(stamp: string): SandboxRow {
  return {
    id: 9501,
    slug: "overnight-oats",
    name: "Overnight oats",
    brand: null,
    barcode: null,
    serving_size: 1,
    serving_unit: "jar",
    calories_kcal: 380,
    protein_g: 18,
    carbs_g: 52,
    fat_g: 11,
    fiber_g: 8,
    sodium_mg: 120,
    sugar_g: 9,
    created_at: stamp,
    updated_at: stamp,
  };
}

function supplement(id: number, slug: string, name: string, stamp: string): SandboxRow {
  return {
    id,
    slug,
    name,
    brand: null,
    form: "capsule",
    serving_size: 1,
    serving_unit: "serving",
    calories_kcal: 0,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
    notes: null,
    created_at: stamp,
    updated_at: stamp,
  };
}

function setRow(
  id: number,
  exerciseId: number,
  setNumber: number,
  weightKg: number,
  reps: number,
  stamp: string,
  profile: string,
): SandboxRow {
  return {
    id,
    profile_id: profile,
    workout_log_id: 9801,
    master_exercise_id: exerciseId,
    set_number: setNumber,
    set_kind: "working",
    weight_kg: weightKg,
    reps,
    is_pr: false,
    pr_type: null,
    reps_in_reserve: null,
    rpe: null,
    rest_seconds: 90,
    notes: null,
    tonnage_kg: weightKg * reps,
    created_at: stamp,
    updated_at: stamp,
  };
}

function oatJar(id: number, day: string, stamp: string, profile: string): SandboxRow {
  return {
    id,
    profile_id: profile,
    food_id: 9501,
    eaten_on: day,
    eaten_at: stamp,
    meal_slot: "breakfast",
    servings: 1,
    calories_kcal: 380,
    protein_g: 18,
    carbs_g: 52,
    fat_g: 11,
    fiber_g: 8,
    notes: `Jar ${id - 9600}`,
    created_at: stamp,
    updated_at: stamp,
  };
}

const RESERVED = new Set([
  "select",
  "order",
  "limit",
  "offset",
  "columns",
  "on_conflict",
  "or",
  "and",
]);
