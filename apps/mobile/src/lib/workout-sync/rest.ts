import { SyncRequestError } from "./errors.ts";
import type { SessionInsert, SetInsert, WorkoutTransport } from "./engine.ts";

export interface RestSession {
  userId: string;
  accessToken: string;
}

export interface RestTransportOptions {
  url: string;
  publishableKey: string;
  readSession: () => Promise<RestSession | null>;
  fetchImpl?: typeof fetch;
}

/**
 * Writes workout_logs and workout_sets through PostgREST.
 * The caller's access token is the bearer token, so row level security stays in force.
 */
export function createSupabaseRestTransport(options: RestTransportOptions): WorkoutTransport {
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = options.url.endsWith("/") ? options.url : `${options.url}/`;

  return {
    async currentUserId() {
      const session = await options.readSession();
      return session?.userId ?? null;
    },
    async insertSession(input) {
      const token = await requiredToken(options.readSession);
      const existing = await findId(
        fetchImpl,
        base,
        options.publishableKey,
        token,
        "workout_logs",
        {
          profile_id: `eq.${input.profileId}`,
          started_at: `eq.${input.startedAt}`,
        },
      );
      if (existing != null) return existing;
      return insertRow(fetchImpl, base, options.publishableKey, token, "workout_logs", sessionBody(input), () =>
        findId(fetchImpl, base, options.publishableKey, token, "workout_logs", {
          profile_id: `eq.${input.profileId}`,
          started_at: `eq.${input.startedAt}`,
        }),
      );
    },
    async insertSet(input) {
      const token = await requiredToken(options.readSession);
      const filters = setFilters(input);
      const existing = await findId(fetchImpl, base, options.publishableKey, token, "workout_sets", filters);
      if (existing != null) return existing;
      return insertRow(fetchImpl, base, options.publishableKey, token, "workout_sets", setBody(input), () =>
        findId(fetchImpl, base, options.publishableKey, token, "workout_sets", filters),
      );
    },
    async deleteSet(remoteId) {
      const token = await requiredToken(options.readSession);
      const url = new URL("rest/v1/workout_sets", base);
      url.searchParams.set("id", `eq.${remoteId}`);
      const response = await request(fetchImpl, url, {
        method: "DELETE",
        headers: {
          ...authHeaders(options.publishableKey, token),
          prefer: "return=minimal",
        },
      });
      if (response.ok || response.status === 404) return;
      throw await toSyncError(response);
    },
  };
}

async function requiredToken(readSession: () => Promise<RestSession | null>): Promise<string> {
  const session = await readSession();
  if (!session?.accessToken) {
    throw new SyncRequestError("Sign in to sync these sets.", { retryable: true, stop: true });
  }
  return session.accessToken;
}

function sessionBody(input: SessionInsert): Record<string, unknown> {
  return {
    profile_id: input.profileId,
    performed_on: input.performedOn,
    started_at: input.startedAt,
    title: input.title,
  };
}

function setBody(input: SetInsert): Record<string, unknown> {
  return {
    profile_id: input.profileId,
    workout_log_id: input.workoutLogId,
    master_exercise_id: input.exerciseId,
    set_number: input.setNumber,
    set_kind: input.setKind === "dropset" ? "dropset" : "working",
    weight_kg: input.weightKg,
    reps: input.reps,
    is_pr: input.isPr === true,
    pr_type: input.prType ?? null,
  };
}

function setFilters(input: SetInsert): Record<string, string> {
  return {
    workout_log_id: `eq.${input.workoutLogId}`,
    master_exercise_id: `eq.${input.exerciseId}`,
    set_number: `eq.${input.setNumber}`,
  };
}

async function findId(
  fetchImpl: typeof fetch,
  base: string,
  publishableKey: string,
  token: string,
  table: string,
  filters: Record<string, string>,
): Promise<number | null> {
  const url = new URL(`rest/v1/${table}`, base);
  url.searchParams.set("select", "id");
  url.searchParams.set("limit", "1");
  for (const [key, value] of Object.entries(filters)) url.searchParams.set(key, value);
  const response = await request(fetchImpl, url, { headers: authHeaders(publishableKey, token) });
  if (!response.ok) throw await toSyncError(response);
  const body = (await response.json()) as unknown;
  const row = Array.isArray(body) ? body[0] : null;
  return readId(row);
}

async function insertRow(
  fetchImpl: typeof fetch,
  base: string,
  publishableKey: string,
  token: string,
  table: string,
  body: Record<string, unknown>,
  recover: () => Promise<number | null>,
): Promise<number> {
  const response = await request(fetchImpl, new URL(`rest/v1/${table}`, base), {
    method: "POST",
    headers: {
      ...authHeaders(publishableKey, token),
      "content-type": "application/json",
      prefer: "return=representation",
    },
    body: JSON.stringify(body),
  });
  if (response.ok) {
    const payload = (await response.json()) as unknown;
    const row = Array.isArray(payload) ? payload[0] : payload;
    const id = readId(row);
    if (id == null) {
      throw new SyncRequestError("Supabase did not return a workout id.", { retryable: true });
    }
    return id;
  }

  const failure = await toSyncError(response);
  if (!failure.conflict) throw failure;
  const existing = await recover();
  if (existing == null) throw failure;
  return existing;
}

function authHeaders(publishableKey: string, token: string): Record<string, string> {
  return {
    apikey: publishableKey,
    authorization: `Bearer ${token}`,
    accept: "application/json",
  };
}

async function request(fetchImpl: typeof fetch, url: URL, init: RequestInit): Promise<Response> {
  try {
    return await fetchImpl(url, init);
  } catch {
    throw new SyncRequestError("The network connection dropped.", {
      retryable: true,
      offline: true,
    });
  }
}

async function toSyncError(response: Response): Promise<SyncRequestError> {
  const body = await readBody(response);
  const code = typeof body.code === "string" ? body.code : null;
  if (response.status === 401 || response.status === 403) {
    return new SyncRequestError("Sign in to sync these sets.", { retryable: true, stop: true });
  }
  if (code === "23505") {
    return new SyncRequestError("That set is already on the server.", { retryable: true, conflict: true });
  }
  if (code === "23503") {
    return new SyncRequestError("That exercise is not in the server catalog yet.", { retryable: false });
  }
  if (code === "23514") {
    return new SyncRequestError("That set is outside the allowed weight or rep range.", { retryable: false });
  }
  const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
  return new SyncRequestError(
    retryable ? "Supabase could not save this workout yet." : "Supabase rejected this workout.",
    { retryable, stop: retryable },
  );
}

async function readBody(response: Response): Promise<{ code?: unknown; message?: unknown }> {
  try {
    const body = (await response.json()) as unknown;
    if (!body || typeof body !== "object") return {};
    return body as { code?: unknown; message?: unknown };
  } catch {
    return {};
  }
}

function readId(row: unknown): number | null {
  if (!row || typeof row !== "object" || !("id" in row)) return null;
  const id = (row as { id: unknown }).id;
  if (typeof id === "number" && Number.isInteger(id)) return id;
  if (typeof id === "string" && /^\d+$/.test(id)) return Number(id);
  return null;
}
