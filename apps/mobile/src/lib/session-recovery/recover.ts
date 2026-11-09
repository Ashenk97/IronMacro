import type { OutboxStore } from "./store.ts";

export type RefreshResult =
  | { ok: true; accessToken: string }
  | { ok: false; offline: boolean };

export interface FlushReport {
  status: "offline" | "flushed" | "auth" | "error";
  flushed: number;
}

const BATCH_SIZE = 50;

/**
 * Refreshes the session, then replays cached writes in order.
 * A still-offline device leaves the queue untouched and does not sign the user out.
 */
export async function flushOutbox(input: {
  store: OutboxStore;
  online: boolean;
  publishableKey: string;
  fetchImpl: typeof fetch;
  refresh: () => Promise<RefreshResult>;
}): Promise<FlushReport> {
  if (!input.online) return { status: "offline", flushed: 0 };

  const refreshed = await input.refresh();
  if (!refreshed.ok) return { status: refreshed.offline ? "offline" : "auth", flushed: 0 };

  const batch = await input.store.listPending(BATCH_SIZE);
  let flushed = 0;
  for (const item of batch) {
    let response: Response;
    try {
      response = await input.fetchImpl(item.url, {
        method: item.method,
        headers: replayHeaders(input.publishableKey, refreshed.accessToken, item.body),
        body: item.body ?? undefined,
      });
    } catch {
      await input.store.markRetry(item.id, "The network connection dropped.");
      return { status: "offline", flushed };
    }

    if (response.ok) {
      await input.store.markDone(item.id);
      flushed += 1;
      continue;
    }
    if (response.status === 409) {
      await input.store.markDone(item.id);
      flushed += 1;
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      await input.store.markRetry(item.id, "The session needs a refresh.");
      return { status: "auth", flushed };
    }
    const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
    if (retryable) {
      await input.store.markRetry(item.id, "Supabase could not save this yet.");
      return { status: "error", flushed };
    }
    await input.store.markError(item.id, "Supabase rejected this change.");
  }

  return { status: "flushed", flushed };
}

function replayHeaders(publishableKey: string, accessToken: string, body: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: publishableKey,
    authorization: `Bearer ${accessToken}`,
    accept: "application/json",
  };
  if (body) headers["content-type"] = "application/json";
  return headers;
}
