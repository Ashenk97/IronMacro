import { isManualWrite, isRefreshRequest, queuedResponse } from "./policy.ts";
import { kickRecovery } from "./signal.ts";

export interface QueuedRequest {
  method: string;
  url: string;
  body: string | null;
  now: string;
}

export interface SessionFetchDeps {
  fetchImpl: typeof fetch;
  isOnline: () => Promise<boolean>;
  enqueue: (write: QueuedRequest) => Promise<void>;
  now?: () => Date;
}

/**
 * Wraps the Supabase client's fetch.
 * An expired access token on an offline device must not surface as a 401:
 * auth refresh throws a network error so GoTrue keeps the refresh token,
 * and PostgREST writes are stored for a later replay.
 */
export function createSessionFetch(deps: SessionFetchDeps): typeof fetch {
  return async (input, init) => {
    const url = requestUrl(input);
    const method = requestMethod(input, init);
    const body = requestBody(init);
    const online = await deps.isOnline();

    if (!online) return offlineResult(deps, url, method, body);

    try {
      const response = await deps.fetchImpl(input, init);
      if ((response.status === 401 || response.status === 403) && !(await deps.isOnline())) {
        return offlineResult(deps, url, method, body);
      }
      return response;
    } catch (error) {
      if (!(await deps.isOnline())) return offlineResult(deps, url, method, body);
      throw error;
    }
  };
}

async function offlineResult(
  deps: SessionFetchDeps,
  url: string,
  method: string,
  body: string | null,
): Promise<Response> {
  // Refresh must fail as a network error. A 401 here makes GoTrue delete an expired session.
  if (isRefreshRequest(url) || !isManualWrite(method, url)) {
    throw new TypeError("Network request failed");
  }
  try {
    await deps.enqueue({ method, url, body, now: new Date(clock(deps)).toISOString() });
    kickRecovery();
  } catch {
    throw new TypeError("Network request failed");
  }
  return queuedResponse(method, body);
}

function clock(deps: SessionFetchDeps): number {
  return (deps.now ?? (() => new Date()))().getTime();
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function requestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method.toUpperCase();
  if (typeof input !== "string" && !(input instanceof URL)) return input.method.toUpperCase();
  return "GET";
}

function requestBody(init?: RequestInit): string | null {
  if (typeof init?.body === "string") return init.body;
  return null;
}
