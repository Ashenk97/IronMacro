import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { SyncRequestError } from "./errors.ts";
import { pushQueuedWorkouts, type WorkoutTransport } from "./engine.ts";
import { parseLegacySession } from "./legacy.ts";
import { createSupabaseRestTransport } from "./rest.ts";
import { connectionWasRestored, workoutSyncLabel } from "./status.ts";
import { openWorkoutStore, type SqlExecutor, type SqlValue, type WorkoutStore } from "./store.ts";

const userId = "00000000-0000-0000-0000-000000000001";
const now = new Date("2026-11-09T08:30:00.000Z");

test("a set is stored locally and queued before any network call", async () => {
  const store = await memoryStore();
  const first = await store.saveSet(setInput());
  const second = await store.saveSet({ ...setInput(), weightKg: 102.5, reps: 6 });
  const other = await store.saveSet({ ...setInput(), exerciseId: 22, exerciseName: "Romanian Deadlift" });

  assert.equal(first.setNumber, 1);
  assert.equal(second.setNumber, 2);
  assert.equal(second.weightKg, 102.5);
  assert.equal(other.setNumber, 1);
  assert.equal(first.sessionLocalId, second.sessionLocalId);
  assert.equal(await store.pendingCount(), 4);
  assert.equal(await store.unsyncedSetCount(), 3);

  const today = await store.listToday("2026-11-09");
  assert.deepEqual(
    today.map((set) => set.exerciseName),
    ["Romanian Deadlift", "Back Squat", "Back Squat"],
  );
});

test("deleting an unsynced set cancels its upload", async () => {
  const store = await memoryStore();
  const saved = await store.saveSet(setInput());
  await store.removeSet(saved.localId);

  assert.equal((await store.listToday("2026-11-09")).length, 0);
  assert.equal(await store.queueState("insert_set", saved.localId), "done");
  assert.equal((await store.listPending(10)).some((item) => item.kind === "delete_set"), false);
});

test("deleting a synced set queues a delete mutation", async () => {
  const store = await memoryStore();
  const saved = await store.saveSet(setInput());
  await store.assignSetRemoteId(saved.localId, 70);
  await store.removeSet(saved.localId);
  const deleted: number[] = [];

  await pushQueuedWorkouts(
    store,
    {
      async currentUserId() {
        return userId;
      },
      async insertSession() {
        return 40;
      },
      async insertSet() {
        return 71;
      },
      async deleteSet(remoteId) {
        deleted.push(remoteId);
      },
    },
    true,
  );

  assert.deepEqual(deleted, [70]);
  assert.equal(await store.queueState("delete_set", "70"), "done");
});

test("an invalid set never enters the queue", async () => {
  const store = await memoryStore();
  await assert.rejects(() => store.saveSet({ ...setInput(), reps: 0 }), /Reps must be between 1 and 1000/);
  await assert.rejects(() => store.saveSet({ ...setInput(), weightKg: 10000 }), /9999/);
  assert.equal(await store.pendingCount(), 0);
});

test("an offline sync leaves the queue on the device", async () => {
  const store = await memoryStore();
  await store.saveSet(setInput());
  const report = await pushQueuedWorkouts(store, unreachableTransport(), false);

  assert.equal(report.status, "offline");
  assert.equal(report.pushed, 0);
  assert.equal(report.pending, 2);
  assert.equal(report.unsyncedSets, 1);
  assert.equal(
    workoutSyncLabel({ sets: 1, unsyncedSets: 1, errors: 0, status: "offline" }),
    "Saved on this device. 1 set will sync when you're back online.",
  );
});

test("a restored connection is the only network edge that should sync", () => {
  assert.equal(connectionWasRestored(null, true), false);
  assert.equal(connectionWasRestored(true, true), false);
  assert.equal(connectionWasRestored(false, false), false);
  assert.equal(connectionWasRestored(false, true), true);
});

test("sync pushes the session and then the set with the server log id", async () => {
  const store = await memoryStore();
  const saved = await store.saveSet(setInput({ reps: 12, weightKg: 80 }));
  const calls: string[] = [];
  const transport: WorkoutTransport = {
    async currentUserId() {
      return userId;
    },
    async insertSession(input) {
      calls.push("session");
      assert.equal(input.profileId, userId);
      assert.equal(input.performedOn, "2026-11-09");
      assert.equal(input.startedAt, now.toISOString());
      return 40;
    },
    async insertSet(input) {
      calls.push("set");
      assert.equal(input.workoutLogId, 40);
      assert.equal(input.exerciseId, saved.exerciseId);
      assert.equal(input.setNumber, 1);
      assert.equal(input.weightKg, 80);
      assert.equal(input.reps, 12);
      return 70;
    },
  };

  const report = await pushQueuedWorkouts(store, transport, true);
  assert.deepEqual(calls, ["session", "set"]);
  assert.equal(report.status, "synced");
  assert.equal(report.pushed, 2);
  assert.equal(report.pending, 0);
  assert.equal(report.unsyncedSets, 0);
  assert.equal((await store.setByLocalId(saved.localId))?.remoteId, 70);

  const again = await pushQueuedWorkouts(store, transport, true);
  assert.equal(again.pushed, 0);
  assert.deepEqual(calls, ["session", "set"]);
  assert.equal(workoutSyncLabel({ sets: 1, unsyncedSets: 0, errors: 0, status: "synced" }), "Synced");
});

test("a dropped connection stops the queue without dropping the set", async () => {
  const store = await memoryStore();
  await store.saveSet(setInput());
  const transport: WorkoutTransport = {
    async currentUserId() {
      return userId;
    },
    async insertSession() {
      throw new SyncRequestError("The network connection dropped.", { retryable: true, offline: true });
    },
    async insertSet() {
      throw new Error("The set should wait until the session exists.");
    },
  };

  const report = await pushQueuedWorkouts(store, transport, true);
  assert.equal(report.status, "offline");
  assert.equal(report.pending, 2);
  assert.equal(report.unsyncedSets, 1);
});

test("a missing catalog exercise stays on the device and is not retried forever", async () => {
  const store = await memoryStore();
  await store.saveSet(setInput());
  const transport: WorkoutTransport = {
    async currentUserId() {
      return userId;
    },
    async insertSession() {
      return 40;
    },
    async insertSet() {
      throw new SyncRequestError("That exercise is not in the server catalog yet.", { retryable: false });
    },
  };

  const report = await pushQueuedWorkouts(store, transport, true);
  assert.equal(report.status, "error");
  assert.equal(report.errors, 1);
  assert.equal(report.unsyncedSets, 1);
  assert.equal(report.pending, 0);
  assert.equal(
    workoutSyncLabel({ sets: 1, unsyncedSets: 1, errors: 1, status: "error" }),
    "Saved on this device. 1 set could not sync.",
  );
});

test("the REST client posts the log, then the set, with the user access token", async () => {
  const calls: { url: string; method: string; body: unknown; apiKey: string | null; authorization: string | null }[] = [];
  const transport = createSupabaseRestTransport({
    url: "http://127.0.0.1:54321",
    publishableKey: "sb_publishable_test",
    readSession: async () => ({ userId, accessToken: "user-access-token" }),
    fetchImpl: async (input, init) => {
      const url = input instanceof URL ? input.toString() : String(input);
      const headers = init?.headers as Record<string, string> | undefined;
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
      calls.push({
        url,
        method: init?.method ?? "GET",
        body,
        apiKey: headers?.apikey ?? null,
        authorization: headers?.authorization ?? null,
      });
      if (url.includes("/rest/v1/workout_logs") && init?.method === "POST") {
        return json([{ id: 40 }]);
      }
      if (url.includes("/rest/v1/workout_sets") && init?.method === "POST") {
        return json([{ id: "70" }]);
      }
      return json([]);
    },
  });

  assert.equal(await transport.currentUserId(), userId);
  assert.equal(
    await transport.insertSession({
      profileId: userId,
      performedOn: "2026-11-09",
      startedAt: now.toISOString(),
      title: null,
    }),
    40,
  );
  assert.equal(
    await transport.insertSet({
      profileId: userId,
      workoutLogId: 40,
      exerciseId: 18,
      setNumber: 1,
      weightKg: 100,
      reps: 8,
    }),
    70,
  );

  const sessionPost = calls.find((call) => call.method === "POST" && call.url.includes("workout_logs"));
  const setPost = calls.find((call) => call.method === "POST" && call.url.includes("workout_sets"));
  assert.equal(sessionPost?.apiKey, "sb_publishable_test");
  assert.equal(sessionPost?.authorization, "Bearer user-access-token");
  assert.deepEqual(sessionPost?.body, {
    profile_id: userId,
    performed_on: "2026-11-09",
    started_at: now.toISOString(),
    title: null,
  });
  assert.deepEqual(setPost?.body, {
    profile_id: userId,
    workout_log_id: 40,
    master_exercise_id: 18,
    set_number: 1,
    set_kind: "working",
    weight_kg: 100,
    reps: 8,
    is_pr: false,
    pr_type: null,
  });
  assert.equal("tonnage_kg" in ((setPost?.body ?? {}) as object), false);
});

test("a repeated set insert reuses the server row instead of creating another", async () => {
  let posts = 0;
  let lookups = 0;
  const transport = createSupabaseRestTransport({
    url: "http://127.0.0.1:54321/",
    publishableKey: "sb_publishable_test",
    readSession: async () => ({ userId, accessToken: "user-access-token" }),
    fetchImpl: async (_input, init) => {
      if (init?.method === "POST") {
        posts += 1;
        return json({ code: "23505", message: "duplicate key" }, 409);
      }
      lookups += 1;
      return json(lookups === 1 ? [] : [{ id: 70 }]);
    },
  });

  const id = await transport.insertSet({
    profileId: userId,
    workoutLogId: 40,
    exerciseId: 18,
    setNumber: 1,
    weightKg: 100,
    reps: 8,
  });
  assert.equal(id, 70);
  assert.equal(posts, 1);
});

test("legacy session json keeps only complete sets", () => {
  const parsed = parseLegacySession(
    JSON.stringify([
      { id: "a", exerciseId: 4, exerciseName: "Row", weightKg: 60, reps: 10, setNumber: 1 },
      { exerciseId: 4, exerciseName: "Row", weightKg: "60", reps: 10, setNumber: 2 },
    ]),
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]?.exerciseName, "Row");
  assert.deepEqual(parseLegacySession("not json"), []);
});

test("imported sets keep separate numbers for each exercise", async () => {
  const store = await memoryStore();
  await store.importSets({
    performedOn: "2026-11-09",
    startedAt: now.toISOString(),
    sets: [
      { exerciseId: 4, exerciseName: "Row", weightKg: 60, reps: 10 },
      { exerciseId: 4, exerciseName: "Row", weightKg: 60, reps: 8 },
      { exerciseId: 9, exerciseName: "Press", weightKg: 40, reps: 12 },
    ],
  });
  const sets = await store.listToday("2026-11-09");
  assert.deepEqual(
    sets.map((set) => [set.exerciseName, set.setNumber]),
    [
      ["Press", 1],
      ["Row", 2],
      ["Row", 1],
    ],
  );
  assert.equal(await store.pendingCount(), 4);
});

test("a stale realtime payload does not revert a newer local set", async () => {
  const store = await memoryStore();
  const saved = await store.saveSet(setInput());
  await store.assignSessionRemoteId(saved.sessionLocalId, 40);
  await store.assignSetRemoteId(saved.localId, 70);

  const ignored = await store.applyRemoteSet({
    remoteId: 70,
    workoutLogId: 40,
    exerciseId: 18,
    setNumber: 1,
    weightKg: 40,
    reps: 3,
    setKind: "working",
    updatedAt: "2026-11-09T08:00:00.000Z",
  });
  const applied = await store.applyRemoteSet({
    remoteId: 70,
    workoutLogId: 40,
    exerciseId: 18,
    setNumber: 1,
    weightKg: 110,
    reps: 5,
    setKind: "working",
    updatedAt: "2026-11-09T09:00:00.000Z",
  });

  const row = await store.setByLocalId(saved.localId);
  assert.equal(ignored, "ignored");
  assert.equal(applied, "applied");
  assert.equal(row?.weightKg, 110);
  assert.equal(row?.reps, 5);
});

async function memoryStore(): Promise<WorkoutStore> {
  return openWorkoutStore(nodeSql(new DatabaseSync(":memory:")));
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
    async transaction<T>(work: () => Promise<T>) {
      db.exec("begin");
      try {
        const value = await work();
        db.exec("commit");
        return value;
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    },
  };
}

function values(params: readonly SqlValue[]): SqlValue[] {
  return [...params];
}

function setInput(overrides: Partial<{ weightKg: number; reps: number; exerciseId: number; exerciseName: string }> = {}) {
  return {
    exerciseId: 18,
    exerciseName: "Back Squat",
    weightKg: 100,
    reps: 8,
    performedOn: "2026-11-09",
    now,
    ...overrides,
  };
}

function unreachableTransport(): WorkoutTransport {
  return {
    async currentUserId() {
      throw new Error("offline sync must not ask for a user");
    },
    async insertSession() {
      throw new Error("offline sync must not post a session");
    },
    async insertSet() {
      throw new Error("offline sync must not post a set");
    },
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}
