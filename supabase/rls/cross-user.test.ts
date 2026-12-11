import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { signSupabaseJwt } from "./jwt.ts";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const MARKER = "rls-cross-user";
const TABLES = ["workout_logs", "meal_logs", "body_measurements"] as const;

const url = (process.env.SUPABASE_URL ?? "http://127.0.0.1:54321").replace(/\/$/, "");
const secret = process.env.SUPABASE_JWT_SECRET ?? "super-secret-jwt-token-with-at-least-32-characters-long";
const issuer = process.env.SUPABASE_JWT_ISS ?? "supabase";

const tokenA = () => signSupabaseJwt({ sub: USER_A, role: "authenticated", email: "rls-a@ironmacro.test" }, secret, issuer);
const tokenB = () => signSupabaseJwt({ sub: USER_B, role: "authenticated", email: "rls-b@ironmacro.test" }, secret, issuer);
const serviceToken = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? signSupabaseJwt({ role: "service_role" }, secret, issuer);
const anonToken = () => process.env.SUPABASE_ANON_KEY ?? signSupabaseJwt({ role: "anon" }, secret, issuer);

describe("signed test JWTs", () => {
  it("gives User A and User B different subjects", () => {
    const [headerA, payloadA] = tokenA().split(".");
    const [headerB, payloadB] = tokenB().split(".");
    expect(headerA).toBeTruthy();
    expect(headerB).toBeTruthy();
    expect(payloadA).not.toBe(payloadB);
    expect(JSON.parse(Buffer.from(payloadA ?? "", "base64url").toString())).toMatchObject({ sub: USER_A, role: "authenticated" });
    expect(JSON.parse(Buffer.from(payloadB ?? "", "base64url").toString())).toMatchObject({ sub: USER_B, role: "authenticated" });
  });
});

const live = await apiReachable();

describe.skipIf(!live)("User A cannot read or change User B's rows", () => {
  let foodId = 0;
  const seeded: Record<(typeof TABLES)[number], number | null> = {
    workout_logs: null,
    meal_logs: null,
    body_measurements: null,
  };

  beforeAll(async () => {
    await ensureUser(USER_A, "rls-a@ironmacro.test");
    await ensureUser(USER_B, "rls-b@ironmacro.test");
    await clearSeededRows();
    await seedUserB();
  });

  afterAll(async () => {
    await clearSeededRows();
    await admin("DELETE", `/auth/v1/admin/users/${USER_A}`);
    await admin("DELETE", `/auth/v1/admin/users/${USER_B}`);
  });

  it.each(TABLES)("reads 0 %s rows belonging to User B", async (table) => {
    const own = await rest("GET", `${table}?select=id,profile_id&profile_id=eq.${USER_B}`, tokenB());
    expect(own.status).toBe(200);
    expect(rows(own.body).length).toBeGreaterThan(0);

    const denied = await rest("GET", `${table}?select=id,profile_id`, tokenA());
    expect([200, 401, 403]).toContain(denied.status);
    if (denied.status === 200) {
      expect(rows(denied.body).filter((row) => row.profile_id === USER_B)).toEqual([]);
    } else {
      expect(rows(denied.body)).toEqual([]);
    }
  });

  it.each(TABLES)("gets 401 or 403 when inserting a %s row for User B", async (table) => {
    const inserted = await rest("POST", table, tokenA(), insertBody(table, USER_B, foodId));
    expect([401, 403]).toContain(inserted.status);
    await expectUntouched(table);
  });

  it.each(TABLES)("gets 401 or 403 when updating or deleting User B's %s row", async (table) => {
    const id = seeded[table];
    expect(id).not.toBeNull();

    const updated = await rest("PATCH", `${table}?id=eq.${id}`, tokenA(), { notes: "stolen-by-a" });
    expect([401, 403, 404]).toContain(updated.status);

    const deleted = await rest("DELETE", `${table}?id=eq.${id}`, tokenA());
    expect([401, 403, 404]).toContain(deleted.status);

    await expectUntouched(table);
  });

  async function seedUserB() {
    foodId = await ensureFood();
    seeded.workout_logs = await insertRow("workout_logs", {
      profile_id: USER_B,
      performed_on: "2026-12-09",
      title: MARKER,
      notes: "owned-by-b",
    });
    seeded.meal_logs = await insertRow("meal_logs", {
      profile_id: USER_B,
      food_id: foodId,
      eaten_on: "2026-12-09",
      meal_slot: "lunch",
      servings: 1,
      calories_kcal: 100,
      protein_g: 10,
      carbs_g: 10,
      fat_g: 2,
      fiber_g: 1,
      notes: "owned-by-b",
    });
    seeded.body_measurements = await insertRow("body_measurements", {
      profile_id: USER_B,
      measured_on: "2026-12-09",
      bodyweight: 80,
      notes: "owned-by-b",
    });
  }

  async function expectUntouched(table: (typeof TABLES)[number]) {
    const id = seeded[table];
    const current = await rest("GET", `${table}?select=id,notes&id=eq.${id}`, serviceToken());
    expect(current.status).toBe(200);
    expect(rows(current.body).map((row) => ({ id: Number(row.id), notes: row.notes }))).toEqual([
      { id: Number(id), notes: "owned-by-b" },
    ]);
  }
});

async function clearSeededRows(): Promise<void> {
  for (const table of TABLES) {
    await rest("DELETE", `${table}?notes=eq.owned-by-b`, serviceToken());
    await rest("DELETE", `${table}?notes=eq.stolen-by-a`, serviceToken());
  }
  await rest("DELETE", "master_foods?slug=eq.rls-cross-user-oats", serviceToken());
}

function insertBody(table: (typeof TABLES)[number], profileId: string, foodId: number): Record<string, unknown> {
  if (table === "workout_logs") {
    return { profile_id: profileId, performed_on: "2026-12-08", title: MARKER, notes: "stolen-by-a" };
  }
  if (table === "meal_logs") {
    return {
      profile_id: profileId,
      food_id: foodId,
      eaten_on: "2026-12-08",
      meal_slot: "snack",
      servings: 1,
      calories_kcal: 1,
      protein_g: 1,
      carbs_g: 1,
      fat_g: 1,
      fiber_g: 0,
      notes: "stolen-by-a",
    };
  }
  return { profile_id: profileId, measured_on: "2026-12-08", bodyweight: 70, notes: "stolen-by-a" };
}

async function ensureFood(): Promise<number> {
  const existing = await rest("GET", "master_foods?select=id&slug=eq.rls-cross-user-oats", serviceToken());
  const found = rows(existing.body)[0];
  if (found) return Number(found.id);
  const created = await rest("POST", "master_foods", serviceToken(), {
    slug: "rls-cross-user-oats",
    name: "RLS oats",
    serving_size: 100,
    serving_unit: "g",
    calories_kcal: 389,
    protein_g: 13.2,
    carbs_g: 66.3,
    fat_g: 6.9,
    fiber_g: 10.6,
  });
  expect(created.status).toBeGreaterThanOrEqual(200);
  expect(created.status).toBeLessThan(300);
  const id = rows(created.body)[0]?.id;
  if (id == null) throw new Error(`Could not seed master_foods: ${created.status} ${stringify(created.body)}`);
  return Number(id);
}

async function insertRow(table: string, body: Record<string, unknown>): Promise<number> {
  const created = await rest("POST", table, serviceToken(), body);
  expect(created.status).toBeGreaterThanOrEqual(200);
  expect(created.status).toBeLessThan(300);
  const id = rows(created.body)[0]?.id;
  if (id == null) throw new Error(`Could not seed ${table}: ${created.status} ${stringify(created.body)}`);
  return Number(id);
}

async function ensureUser(id: string, email: string): Promise<void> {
  const created = await admin("POST", "/auth/v1/admin/users", {
    id,
    email,
    password: "rls-cross-user-password",
    email_confirm: true,
  });
  if (created.status === 200 || created.status === 201 || created.status === 422) return;
  throw new Error(`Could not create ${email}: ${created.status} ${stringify(created.body)}`);
}

async function apiReachable(): Promise<boolean> {
  try {
    const response = await fetch(`${url}/auth/v1/health`, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function rest(
  method: string,
  path: string,
  jwt: string,
  body?: Record<string, unknown>,
): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: anonToken(),
      authorization: `Bearer ${jwt}`,
      accept: "application/json",
      "content-type": "application/json",
      prefer: "return=representation,handling=strict",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await readBody(response) };
}

async function admin(method: string, path: string, body?: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: serviceToken(),
      authorization: `Bearer ${serviceToken()}`,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await readBody(response) };
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function rows(body: unknown): Array<{ id?: number; profile_id?: string; notes?: string }> {
  return Array.isArray(body) ? (body as Array<{ id?: number; profile_id?: string; notes?: string }>) : [];
}

function stringify(body: unknown): string {
  return typeof body === "string" ? body : JSON.stringify(body);
}
