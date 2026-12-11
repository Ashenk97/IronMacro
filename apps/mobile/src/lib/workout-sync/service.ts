import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  formatPrBadge,
  sandboxAddSet,
  sandboxExerciseName,
  sandboxRemoveSet,
  sandboxTodaySets,
  useSandbox,
} from "@ironmacro/db";
import { AppState } from "react-native";
import * as Network from "expo-network";

import { pushQueuedWorkouts, type SyncReport, type WorkoutTransport } from "./engine.ts";
import { parseLegacySession } from "./legacy.ts";
import { createSupabaseRestTransport } from "./rest.ts";
import { openSqliteWorkoutStore } from "./sqlite.ts";
import { connectionWasRestored, deviceIsOnline } from "./status.ts";
import type { RemoteSession, RemoteSet, StoredSet, WorkoutStore } from "./store.ts";
import { forgetCustomSet, rememberCustomSet } from "@/lib/custom-exercises";
import { supabase } from "@/lib/supabase";

const LEGACY_SESSION_KEY = "ironmacro.workout-session";

export interface LoggedSet {
  id: string;
  exerciseId: number;
  exerciseName: string;
  weightKg: number;
  reps: number;
  setNumber: number;
  isPr: boolean;
  prType: "weight" | "reps" | "volume" | "e1rm" | null;
  prBadge: string | null;
  setKind?: "working" | "dropset";
}

export interface SaveWorkoutSetInput {
  exerciseId: number;
  exerciseName: string;
  weightKg: number;
  reps: number;
  setKind?: "working" | "dropset";
}

interface SavedWorkoutSet {
  set: LoggedSet;
  report: SyncReport;
}

let storePromise: Promise<WorkoutStore> | null = null;
let migration: Promise<void> | null = null;
let chain: Promise<void> = Promise.resolve();
let watching = false;
let lastOnline: boolean | null = null;
let latest: SyncReport | null = null;
const listeners = new Set<(report: SyncReport) => void>();

export function loadTodayWorkout(): Promise<LoggedSet[]> {
  if (useSandbox.getState().isSandboxMode) {
    return Promise.resolve(sandboxTodaySets(localDateISO()).map(sandboxRowToLogged));
  }
  return serialized(async () => {
    const store = await readyStore();
    const rows = await store.listToday(localDateISO());
    return rows.map(toLoggedSet);
  });
}

/** Writes the set to SQLite and queues the server mutation before any network call. */
export function saveWorkoutSet(input: SaveWorkoutSetInput): Promise<SavedWorkoutSet> {
  if (useSandbox.getState().isSandboxMode) {
    const row = sandboxAddSet({ ...input, day: localDateISO() });
    return Promise.resolve({
      set: sandboxRowToLogged(row),
      report: publish({ status: "synced", pushed: 0, pending: 0, unsyncedSets: 0, errors: 0 }),
    });
  }
  const saved = serialized(async () => {
    const store = await readyStore();
    const performedOn = localDateISO();
    const row = await store.saveSet({
      ...input,
      performedOn,
      now: new Date(),
    });
    if (input.exerciseId < 0) {
      await rememberCustomSet(input.exerciseId, {
        performedOn,
        weightKg: row.weightKg,
        reps: row.reps,
        setKind: row.setKind,
      });
    }
    const report = await snapshot(store, statusAfterLocalSave());
    return { set: toLoggedSet(row), report };
  });
  void saved.then(() => syncQueuedWorkouts());
  return saved;
}

export function deleteWorkoutSet(localId: string): Promise<void> {
  if (useSandbox.getState().isSandboxMode) {
    sandboxRemoveSet(Number(localId));
    return Promise.resolve();
  }
  const removed = serialized(async () => {
    const store = await readyStore();
    const existing = await store.setByLocalId(localId);
    const session = existing ? await store.sessionByLocalId(existing.sessionLocalId) : null;
    await store.removeSet(localId);
    if (existing && session && existing.exerciseId < 0) {
      await forgetCustomSet(existing.exerciseId, {
        performedOn: session.performedOn,
        weightKg: existing.weightKg,
        reps: existing.reps,
        setKind: existing.setKind,
      });
    }
  });
  void removed.then(() => syncQueuedWorkouts());
  return removed;
}

/**
 * Background sync. Saves stay on the device when the network is down, and this
 * pushes the queue to the Supabase REST API once a connection is available.
 */
export function syncQueuedWorkouts(): Promise<SyncReport> {
  if (useSandbox.getState().isSandboxMode) {
    return Promise.resolve(publish({ status: "synced", pushed: 0, pending: 0, unsyncedSets: 0, errors: 0 }));
  }
  return serialized(async () => {
    const store = await readyStore();
    const online = deviceIsOnline(await Network.getNetworkStateAsync());
    lastOnline = online;
    if (!online) return publish(await snapshot(store, "offline"));

    const transport = createTransport();
    if (!transport) return publish(await snapshot(store, "not_configured"));

    return publish(await pushQueuedWorkouts(store, transport, true));
  });
}

export type { SyncReport };

export function startWorkoutSync(listener?: (report: SyncReport) => void): () => void {
  if (listener) listeners.add(listener);
  if (!watching) {
    watching = true;
    void readyStore().then((store) => watchRemoteWorkouts(store));
    Network.addNetworkStateListener((state) => {
      const online = deviceIsOnline(state);
      const restored = connectionWasRestored(lastOnline, online);
      lastOnline = online;
      if (restored) void syncQueuedWorkouts();
    });
    AppState.addEventListener("change", (next) => {
      if (next === "active") void syncQueuedWorkouts();
    });
  }
  void Network.getNetworkStateAsync().then((state) => {
    if (lastOnline === null) lastOnline = deviceIsOnline(state);
  });
  void syncQueuedWorkouts();
  return () => {
    if (listener) listeners.delete(listener);
  };
}

function watchRemoteWorkouts(store: WorkoutStore): void {
  const client = supabase as RealtimeClient | null;
  if (!client) return;
  client
    .channel("ironmacro-workout-lww")
    .on("postgres_changes", { event: "*", schema: "public", table: "workout_logs" }, (payload) => {
      const session = remoteSession(payload);
      if (!session) return;
      void serialized(async () => {
        const result = await store.applyRemoteSession(session);
        if (result === "applied") await snapshot(store, "synced").then(publish);
      });
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "workout_sets" }, (payload) => {
      const set = remoteSet(payload);
      if (!set) return;
      void serialized(async () => {
        const result = await store.applyRemoteSet(set);
        if (result === "applied") await snapshot(store, "synced").then(publish);
      });
    })
    .subscribe();
}

function remoteSession(payload: RealtimePayload): RemoteSession | null {
  const row = payload.eventType === "DELETE" ? null : recordOf(payload.new);
  if (!row) return null;
  const remoteId = Number(row.id);
  const performedOn = typeof row.performed_on === "string" ? row.performed_on : "";
  const startedAt = typeof row.started_at === "string" ? row.started_at : "";
  const updatedAt = typeof row.updated_at === "string" ? row.updated_at : "";
  if (!Number.isInteger(remoteId) || !performedOn || !startedAt || !updatedAt) return null;
  return {
    remoteId,
    performedOn,
    startedAt,
    title: typeof row.title === "string" ? row.title : null,
    updatedAt,
  };
}

function remoteSet(payload: RealtimePayload): RemoteSet | null {
  const row = payload.eventType === "DELETE" ? null : recordOf(payload.new);
  if (!row) return null;
  const remoteId = Number(row.id);
  const workoutLogId = Number(row.workout_log_id);
  const exerciseId = Number(row.master_exercise_id);
  const setNumber = Number(row.set_number);
  const weightKg = Number(row.weight_kg);
  const reps = Number(row.reps);
  const updatedAt = typeof row.updated_at === "string" ? row.updated_at : "";
  if (
    !Number.isInteger(remoteId) ||
    !Number.isInteger(workoutLogId) ||
    !Number.isInteger(exerciseId) ||
    !Number.isInteger(setNumber) ||
    !Number.isFinite(weightKg) ||
    !Number.isInteger(reps) ||
    !updatedAt
  ) {
    return null;
  }
  return {
    remoteId,
    workoutLogId,
    exerciseId,
    setNumber,
    weightKg,
    reps,
    setKind: row.set_kind === "dropset" ? "dropset" : "working",
    updatedAt,
  };
}

function recordOf(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}

interface RealtimePayload {
  eventType: string;
  new: unknown;
  old: unknown;
}

interface RealtimeClient {
  channel(name: string): {
    on(
      event: "postgres_changes",
      filter: Record<string, string>,
      callback: (payload: RealtimePayload) => void,
    ): {
      on(
        event: "postgres_changes",
        filter: Record<string, string>,
        callback: (payload: RealtimePayload) => void,
      ): { subscribe(): unknown };
    };
  };
}

function createTransport(): WorkoutTransport | null {
  const client = supabase;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!client || !url || !publishableKey) return null;
  return createSupabaseRestTransport({
    url,
    publishableKey,
    readSession: async () => {
      const { data, error } = await client.auth.getSession();
      const session = data.session;
      if (error || !session?.access_token || !session.user?.id) return null;
      return { userId: session.user.id, accessToken: session.access_token };
    },
  });
}

async function readyStore(): Promise<WorkoutStore> {
  storePromise ??= openSqliteWorkoutStore().catch((error: unknown) => {
    storePromise = null;
    throw error;
  });
  const store = await storePromise;
  migration ??= migrateLegacySession(store).catch((error: unknown) => {
    migration = null;
    throw error;
  });
  await migration;
  return store;
}

async function migrateLegacySession(store: WorkoutStore): Promise<void> {
  const raw = await AsyncStorage.getItem(LEGACY_SESSION_KEY);
  if (!raw) return;
  const legacy = parseLegacySession(raw);
  const today = localDateISO();
  const existing = await store.listToday(today);
  if (existing.length === 0 && legacy.length > 0) {
    const startedAt = new Date().toISOString();
    await store.importSets({
      performedOn: today,
      startedAt,
      sets: [...legacy].reverse().map((set) => ({
        exerciseId: set.exerciseId,
        exerciseName: set.exerciseName,
        weightKg: set.weightKg,
        reps: set.reps,
      })),
    });
  }
  await AsyncStorage.removeItem(LEGACY_SESSION_KEY);
}

async function snapshot(store: WorkoutStore, status: SyncReport["status"]): Promise<SyncReport> {
  const [pending, unsyncedSets, errors] = await Promise.all([
    store.pendingCount(),
    store.unsyncedSetCount(),
    store.errorCount(),
  ]);
  return { status, pushed: 0, pending, unsyncedSets, errors };
}

function statusAfterLocalSave(): SyncReport["status"] {
  if (lastOnline === false) return "offline";
  if (latest?.status === "signed_out" || latest?.status === "not_configured") return latest.status;
  return "idle";
}

function publish(report: SyncReport): SyncReport {
  latest = report;
  for (const listener of listeners) listener(report);
  return report;
}

function serialized<T>(work: () => Promise<T>): Promise<T> {
  const run = chain.then(work, work);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function sandboxRowToLogged(row: Record<string, unknown>): LoggedSet {
  const exerciseId = Number(row.master_exercise_id);
  return {
    id: String(row.id),
    exerciseId,
    exerciseName: sandboxExerciseName(exerciseId),
    weightKg: Number(row.weight_kg),
    reps: Number(row.reps),
    setNumber: Number(row.set_number),
    isPr: false,
    prType: null,
    prBadge: null,
  };
}

function toLoggedSet(row: StoredSet): LoggedSet {
  return {
    id: row.localId,
    exerciseId: row.exerciseId,
    exerciseName: row.exerciseName,
    weightKg: row.weightKg,
    reps: row.reps,
    setNumber: row.setNumber,
    isPr: row.isPr,
    prType: row.prType,
    prBadge: row.isPr && row.prType ? formatPrBadge(row.prType, row.reps) : null,
    setKind: row.setKind,
  };
}

function localDateISO(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
