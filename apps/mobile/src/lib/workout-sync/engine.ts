import { asSyncError } from "./errors.ts";
import type { QueuedMutation, WorkoutStore } from "./store.ts";

export interface SyncReport {
  status: "idle" | "offline" | "signed_out" | "not_configured" | "synced" | "error";
  pushed: number;
  pending: number;
  unsyncedSets: number;
  errors: number;
}

export interface SessionInsert {
  profileId: string;
  performedOn: string;
  startedAt: string;
  title: string | null;
}

export interface SetInsert {
  profileId: string;
  workoutLogId: number;
  exerciseId: number;
  setNumber: number;
  weightKg: number;
  reps: number;
  setKind?: "working" | "dropset";
  isPr?: boolean;
  prType?: "weight" | "reps" | "volume" | "e1rm" | null;
}

export interface WorkoutTransport {
  currentUserId(): Promise<string | null>;
  insertSession(input: SessionInsert): Promise<number>;
  insertSet(input: SetInsert): Promise<number>;
  deleteSet?(remoteId: number): Promise<void>;
}

const BATCH_SIZE = 50;

/**
 * Pushes queued workout logs in order. Offline calls leave the queue untouched.
 * A set waits until its session has a server id, so the log exists before its sets.
 */
export async function pushQueuedWorkouts(
  store: WorkoutStore,
  transport: WorkoutTransport,
  online: boolean,
): Promise<SyncReport> {
  if (!online) return snapshot(store, "offline", 0);

  let userId: string | null;
  try {
    userId = await transport.currentUserId();
  } catch (error) {
    const failure = asSyncError(error);
    if (failure.offline) return snapshot(store, "offline", 0);
    throw failure;
  }
  if (!userId) return snapshot(store, "signed_out", 0);

  const batch = await store.listPending(BATCH_SIZE);
  let pushed = 0;

  for (const item of batch) {
    try {
      const sent = await pushItem(store, transport, userId, item);
      if (sent) pushed += 1;
    } catch (error) {
      const failure = asSyncError(error);
      await store.markQueue(item.id, failure.retryable ? "pending" : "error", failure.message);
      if (failure.stop) {
        return snapshot(store, failure.offline ? "offline" : "signed_out", pushed);
      }
    }
  }

  const report = await snapshot(store, "synced", pushed);
  if (report.errors > 0) return { ...report, status: "error" };
  return report;
}

async function pushItem(
  store: WorkoutStore,
  transport: WorkoutTransport,
  userId: string,
  item: QueuedMutation,
): Promise<boolean> {
  if (item.kind === "insert_session") {
    const session = await store.sessionByLocalId(item.entityLocalId);
    if (!session || session.remoteId != null) {
      await store.markQueue(item.id, "done", null);
      return false;
    }
    const remoteId = await transport.insertSession({
      profileId: userId,
      performedOn: session.performedOn,
      startedAt: session.startedAt,
      title: session.title,
    });
    await store.assignSessionRemoteId(session.localId, remoteId);
    await store.markQueue(item.id, "done", null);
    return true;
  }

  if (item.kind === "delete_set") {
    const remoteId = Number(item.entityLocalId);
    if (!Number.isInteger(remoteId) || remoteId <= 0 || !transport.deleteSet) {
      await store.markQueue(item.id, "done", null);
      return false;
    }
    await transport.deleteSet(remoteId);
    await store.markQueue(item.id, "done", null);
    return true;
  }

  const set = await store.setByLocalId(item.entityLocalId);
  if (!set || set.remoteId != null) {
    await store.markQueue(item.id, "done", null);
    return false;
  }
  const session = await store.sessionByLocalId(set.sessionLocalId);
  if (!session?.remoteId) {
    const parent = await store.queueState("insert_session", set.sessionLocalId);
    if (parent === "error") {
      await store.markQueue(item.id, "error", "This workout could not sync.");
    }
    return false;
  }
  const remoteId = await transport.insertSet({
    profileId: userId,
    workoutLogId: session.remoteId,
    exerciseId: set.exerciseId,
    setNumber: set.setNumber,
    weightKg: set.weightKg,
    reps: set.reps,
    setKind: set.setKind,
    isPr: set.isPr,
    prType: set.prType,
  });
  await store.assignSetRemoteId(set.localId, remoteId);
  await store.markQueue(item.id, "done", null);
  return true;
}

async function snapshot(
  store: WorkoutStore,
  status: SyncReport["status"],
  pushed: number,
): Promise<SyncReport> {
  const [pending, unsyncedSets, errors] = await Promise.all([
    store.pendingCount(),
    store.unsyncedSetCount(),
    store.errorCount(),
  ]);
  return { status, pushed, pending, unsyncedSets, errors };
}
