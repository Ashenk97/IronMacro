import { AppState } from "react-native";
import * as Network from "expo-network";

import { supabase } from "@/lib/supabase";
import { connectionWasRestored, deviceIsOnline } from "@/lib/workout-sync/status";
import { syncQueuedWorkouts } from "@/lib/workout-sync/service";

import { deviceIsOnlineNow } from "./network.ts";
import { readPersistedAuthSession } from "./persist.ts";
import { flushOutbox, type RefreshResult } from "./recover.ts";
import { setRecoveryKick } from "./signal.ts";

let watching = false;
let lastOnline: boolean | null = null;
let chain: Promise<void> = Promise.resolve();
let voluntary = false;

export function beginVoluntarySignOut(): void {
  voluntary = true;
}

export function endVoluntarySignOut(): void {
  voluntary = false;
}

export function isVoluntarySignOut(): boolean {
  return voluntary;
}

/**
 * Refreshes the session and flushes the SQLite outbox once the device is online.
 * Offline calls return without touching the auth session.
 */
export function startSessionRecovery(): () => void {
  const stopKick = setRecoveryKick(() => {
    void flushSessionQueue();
  });
  if (!watching) {
    watching = true;
    Network.addNetworkStateListener((state) => {
      const online = deviceIsOnline(state);
      const restored = connectionWasRestored(lastOnline, online);
      lastOnline = online;
      if (restored) void flushSessionQueue();
    });
    AppState.addEventListener("change", (next) => {
      if (next === "active") void flushSessionQueue();
    });
  }
  void Network.getNetworkStateAsync().then((state) => {
    if (lastOnline === null) lastOnline = deviceIsOnline(state);
  });
  void flushSessionQueue();
  return () => {
    stopKick();
  };
}

export function flushSessionQueue(): Promise<void> {
  const run = chain.then(flushOnce, flushOnce);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function flushOnce(): Promise<void> {
  const client = supabase;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!client || !url || !publishableKey) return;
  if (!(await deviceIsOnlineNow())) return;

  const { data } = await client.auth.getSession();
  const { openSqliteOutbox } = await import("./sqlite.ts");
  const store = await openSqliteOutbox();
  const accessToken = data.session?.access_token ?? null;

  if (!accessToken) {
    const persisted = await readPersistedAuthSession();
    if (!persisted) return;
    const report = await flushOutbox({
      store,
      online: true,
      publishableKey,
      fetchImpl: globalThis.fetch.bind(globalThis),
      refresh: () => refreshCurrentSession(client),
    });
    if (report.status === "flushed") await syncQueuedWorkouts();
    return;
  }

  if ((await store.pendingCount()) === 0) {
    await syncQueuedWorkouts();
    return;
  }

  const report = await flushOutbox({
    store,
    online: true,
    publishableKey,
    fetchImpl: globalThis.fetch.bind(globalThis),
    refresh: async () => ({ ok: true, accessToken }),
  });
  if (report.status === "flushed") await syncQueuedWorkouts();
}

async function refreshCurrentSession(client: NonNullable<typeof supabase>): Promise<RefreshResult> {
  const { data, error } = await client.auth.refreshSession();
  if (error || !data.session?.access_token) {
    const retryable = error?.name === "AuthRetryableFetchError" || /network|fetch|offline/i.test(error?.message ?? "");
    return { ok: false, offline: retryable || !(await deviceIsOnlineNow()) };
  }
  return { ok: true, accessToken: data.session.access_token };
}
