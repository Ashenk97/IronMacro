import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { createSessionFetch } from "./fetch.ts";
import { accessTokenExpired, isExpiredJwtMessage } from "./jwt.ts";
import { OFFLINE_SAVED, QUEUED_HEADER, shouldHoldSession } from "./policy.ts";
import { flushOutbox } from "./recover.ts";
import { authStorageKey, parsePersistedSession } from "./session-json.ts";
import { openOutboxStore, type OutboxStore, type SqlExecutor, type SqlValue } from "./store.ts";

const now = new Date("2026-11-10T00:00:00.000Z");
const expired = jwt(Math.floor(now.getTime() / 1000) - 60);
const fresh = jwt(Math.floor(now.getTime() / 1000) + 3600);
const userId = "00000000-0000-0000-0000-000000000001";

test("an access token is expired only after its exp claim", () => {
  assert.equal(accessTokenExpired(expired, now.getTime()), true);
  assert.equal(accessTokenExpired(fresh, now.getTime()), false);
  assert.equal(accessTokenExpired("not-a-jwt", now.getTime()), false);
  assert.equal(isExpiredJwtMessage("JWT expired"), true);
  assert.equal(isExpiredJwtMessage("permission denied"), false);
});

test("an expired session is held only while the device is offline", () => {
  const session = { accessToken: expired, expiresAt: Math.floor(now.getTime() / 1000) - 60 };
  assert.equal(shouldHoldSession({ online: false, voluntary: false, session, nowMs: now.getTime() }), true);
  assert.equal(shouldHoldSession({ online: true, voluntary: false, session, nowMs: now.getTime() }), false);
  assert.equal(shouldHoldSession({ online: false, voluntary: true, session, nowMs: now.getTime() }), false);
  assert.equal(
    shouldHoldSession({
      online: false,
      voluntary: false,
      session: { accessToken: fresh, expiresAt: Math.floor(now.getTime() / 1000) + 3600 },
      nowMs: now.getTime(),
    }),
    false,
  );
  assert.equal(shouldHoldSession({ online: false, voluntary: false, session: null, nowMs: now.getTime() }), false);
});

test("a stored session keeps the user id without the service role", () => {
  assert.equal(authStorageKey("https://example.supabase.co"), "sb-example-auth-token");
  const parsed = parsePersistedSession(
    JSON.stringify({
      access_token: expired,
      refresh_token: "refresh-token",
      expires_at: 1,
      user: { id: userId, email: "lifter@example.com" },
    }),
  );
  assert.equal(parsed?.userId, userId);
  assert.equal(parsed?.email, "lifter@example.com");
  assert.equal(parsePersistedSession("not json"), null);
});

test("an offline profile write is cached and a refresh failure does not look like a logout", async () => {
  const store = await memoryStore();
  let calls = 0;
  let kicked = false;
  const wrapped = createSessionFetch({
    fetchImpl: async () => {
      calls += 1;
      return json({ ok: true });
    },
    isOnline: async () => false,
    enqueue: (write) => store.enqueue(write).then(() => undefined),
    now: () => now,
  });
  const { setRecoveryKick } = await import("./signal.ts");
  const stop = setRecoveryKick(() => {
    kicked = true;
  });

  const saved = await wrapped("https://example.supabase.co/rest/v1/profiles?id=eq." + userId, {
    method: "PATCH",
    headers: { authorization: `Bearer ${expired}` },
    body: JSON.stringify({ body_weight_kg: 80 }),
  });
  assert.equal(calls, 0);
  assert.equal(saved.status, 200);
  assert.equal(saved.headers.get(QUEUED_HEADER), "1");
  assert.equal(kicked, true);
  assert.equal(await store.pendingCount(), 1);

  await assert.rejects(
    () => wrapped("https://example.supabase.co/auth/v1/token?grant_type=refresh_token", { method: "POST" }),
    /Network request failed/,
  );
  assert.equal(await store.pendingCount(), 1);
  assert.equal(OFFLINE_SAVED.includes("sync when you're back online"), true);
  stop();
});

test("the same offline write is stored once", async () => {
  const store = await memoryStore();
  const body = JSON.stringify({ body_weight_kg: 80 });
  const first = await store.enqueue({
    method: "PATCH",
    url: "https://example.supabase.co/rest/v1/profiles",
    body,
    now: now.toISOString(),
  });
  const second = await store.enqueue({
    method: "patch",
    url: "https://example.supabase.co/rest/v1/profiles",
    body,
    now: now.toISOString(),
  });
  assert.equal(second, first);
  assert.equal(await store.pendingCount(), 1);
});

test("an online request still reaches Supabase, including a 401", async () => {
  const store = await memoryStore();
  let calls = 0;
  const wrapped = createSessionFetch({
    fetchImpl: async () => {
      calls += 1;
      return json({ message: "JWT expired" }, 401);
    },
    isOnline: async () => true,
    enqueue: (write) => store.enqueue(write).then(() => undefined),
    now: () => now,
  });
  const response = await wrapped("https://example.supabase.co/rest/v1/profiles", {
    method: "PATCH",
    headers: { authorization: `Bearer ${expired}` },
    body: JSON.stringify({ body_weight_kg: 80 }),
  });
  assert.equal(response.status, 401);
  assert.equal(calls, 1);
  assert.equal(await store.pendingCount(), 0);
});

test("a 401 that lands after the device drops offline is cached instead of returned", async () => {
  const store = await memoryStore();
  let online = true;
  const wrapped = createSessionFetch({
    fetchImpl: async () => {
      online = false;
      return json({ message: "JWT expired" }, 401);
    },
    isOnline: async () => online,
    enqueue: (write) => store.enqueue(write).then(() => undefined),
    now: () => now,
  });
  const response = await wrapped("https://example.supabase.co/rest/v1/profiles", {
    method: "PATCH",
    body: JSON.stringify({ body_weight_kg: 80 }),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get(QUEUED_HEADER), "1");
  assert.equal(await store.pendingCount(), 1);
});

test("a restored connection refreshes the session and replays the cached write", async () => {
  const store = await memoryStore();
  await store.enqueue({
    method: "PATCH",
    url: "https://example.supabase.co/rest/v1/profiles?id=eq." + userId,
    body: JSON.stringify({ body_weight_kg: 80 }),
    now: now.toISOString(),
  });
  const calls: { authorization: string | null; body: string | null }[] = [];
  const report = await flushOutbox({
    store,
    online: true,
    publishableKey: "sb_publishable_test",
    fetchImpl: async (_input, init) => {
      const headers = init?.headers as Record<string, string>;
      calls.push({ authorization: headers.authorization ?? null, body: typeof init?.body === "string" ? init.body : null });
      return json([{ id: userId }]);
    },
    refresh: async () => ({ ok: true, accessToken: fresh }),
  });
  assert.equal(report.status, "flushed");
  assert.equal(report.flushed, 1);
  assert.equal(calls[0]?.authorization, `Bearer ${fresh}`);
  assert.equal(await store.pendingCount(), 0);
});

test("an offline flush does not refresh or drop the cached write", async () => {
  const store = await memoryStore();
  await store.enqueue({
    method: "PATCH",
    url: "https://example.supabase.co/rest/v1/profiles",
    body: "{}",
    now: now.toISOString(),
  });
  let refreshed = false;
  const report = await flushOutbox({
    store,
    online: false,
    publishableKey: "sb_publishable_test",
    fetchImpl: async () => json([]),
    refresh: async () => {
      refreshed = true;
      return { ok: false, offline: true };
    },
  });
  assert.equal(report.status, "offline");
  assert.equal(refreshed, false);
  assert.equal(await store.pendingCount(), 1);
});

test("a rejected refresh leaves the write queued", async () => {
  const store = await memoryStore();
  await store.enqueue({
    method: "PATCH",
    url: "https://example.supabase.co/rest/v1/profiles",
    body: "{}",
    now: now.toISOString(),
  });
  const report = await flushOutbox({
    store,
    online: true,
    publishableKey: "sb_publishable_test",
    fetchImpl: async () => json([]),
    refresh: async () => ({ ok: false, offline: false }),
  });
  assert.equal(report.status, "auth");
  assert.equal(await store.pendingCount(), 1);
});

async function memoryStore(): Promise<OutboxStore> {
  return openOutboxStore(nodeSql(new DatabaseSync(":memory:")));
}

function nodeSql(db: DatabaseSync): SqlExecutor {
  return {
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params = []) {
      const result = db.prepare(sql).run(...values(params));
      return { lastInsertRowId: Number(result.lastInsertRowid) };
    },
    async all<T>(sql: string, params: readonly SqlValue[] = []) {
      return db.prepare(sql).all(...values(params)) as T[];
    },
  };
}

function values(params: readonly SqlValue[]): SqlValue[] {
  return [...params];
}

function jwt(exp: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ exp, sub: "00000000-0000-0000-0000-000000000001" })).toString("base64url");
  return `${header}.${payload}.sig`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}
