import {
  mutateSandbox,
  querySandbox,
  sandboxCatalog,
  sandboxOwns,
  shadowSandboxTable,
  type SandboxRow,
} from "./sandbox-memory.ts";
import { useSandbox } from "./sandbox-store.ts";

/**
 * Routes PostgREST reads and writes through the sandbox while it is active.
 * Auth and every other origin still use the real fetch.
 */
export function createSandboxFetch(baseFetch: typeof fetch): typeof fetch {
  return async (input, init) => {
    if (!useSandbox.getState().isSandboxMode) return baseFetch(input, init);
    const url = requestUrl(input);
    const parsed = parseRestUrl(url);
    if (!parsed) return baseFetch(input, init);

    const method = requestMethod(input, init).toUpperCase();
    const headers = requestHeaders(input, init);

    if (method === "GET" || method === "HEAD") {
      if (sandboxOwns(parsed.table)) return jsonResult(querySandbox(parsed.table, parsed.url, headers));
      if (sandboxCatalog(parsed.table)) return mergeCatalog(parsed.table, parsed.url, headers, input, init, baseFetch);
      return readThrough(parsed.table, parsed.url, headers, input, init, baseFetch);
    }

    if (method !== "POST" && method !== "PATCH" && method !== "DELETE") return baseFetch(input, init);

    if (!sandboxOwns(parsed.table) && !sandboxCatalog(parsed.table)) {
      await snapshotTable(parsed, headers, baseFetch);
    }
    const body = await requestBody(input, init);
    const result = mutateSandbox(parsed.table, method, parsed.url, body, headers);
    if (result.minimal) return new Response(null, { status: result.status === 406 ? 406 : 204 });
    return jsonResult(result);
  };
}

async function mergeCatalog(
  table: string,
  url: URL,
  headers: Headers,
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  baseFetch: typeof fetch,
): Promise<Response> {
  const local = querySandbox(table, url, headers);
  try {
    const remote = await baseFetch(input, init);
    if (!remote.ok) {
      if (local.rows.length > 0) return jsonResult(local);
      return remote;
    }
    const payload = (await remote.json()) as unknown;
    const remoteRows = Array.isArray(payload) ? payload.filter(isRow) : [];
    const seen = new Set(remoteRows.map((row) => String(row.id)));
    const merged = [...remoteRows, ...local.rows.filter((row) => !seen.has(String(row.id)))];
    return Response.json(merged);
  } catch (error) {
    if (local.rows.length > 0) return jsonResult(local);
    throw error;
  }
}

async function readThrough(
  table: string,
  url: URL,
  headers: Headers,
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  baseFetch: typeof fetch,
): Promise<Response> {
  const local = querySandbox(table, url, headers);
  try {
    const remote = await baseFetch(input, init);
    if (!remote.ok) return jsonResult(local);
    return remote;
  } catch {
    return jsonResult(local);
  }
}

async function snapshotTable(
  parsed: { table: string; url: URL },
  headers: Headers,
  baseFetch: typeof fetch,
): Promise<void> {
  const snapshot = new URL(parsed.url);
  snapshot.search = "";
  snapshot.searchParams.set("select", "*");
  try {
    const response = await baseFetch(snapshot, { method: "GET", headers });
    if (!response.ok) {
      shadowSandboxTable(parsed.table, []);
      return;
    }
    const payload = (await response.json()) as unknown;
    shadowSandboxTable(parsed.table, Array.isArray(payload) ? payload.filter(isRow) : []);
  } catch {
    shadowSandboxTable(parsed.table, []);
  }
}

function jsonResult(result: { rows: SandboxRow[]; status: number; single: boolean }): Response {
  if (result.status === 406) {
    const count = result.rows.length;
    return Response.json(
      {
        code: "PGRST116",
        details: count === 0 ? "The result contains 0 rows" : `The result contains ${count} rows`,
        hint: null,
        message: "JSON object requested, multiple (or no) rows returned",
      },
      { status: 406 },
    );
  }
  return Response.json(result.single ? result.rows[0] : result.rows, { status: result.status });
}

function parseRestUrl(value: string): { table: string; url: URL } | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const match = url.pathname.match(/\/rest\/v1\/([^/]+)$/);
  if (!match) return null;
  return { table: decodeURIComponent(match[1]), url };
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function requestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method;
  if (typeof input !== "string" && !(input instanceof URL)) return input.method;
  return "GET";
}

function requestHeaders(input: RequestInfo | URL, init?: RequestInit): Headers {
  const headers = new Headers(typeof input !== "string" && !(input instanceof URL) ? input.headers : undefined);
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
  return headers;
}

async function requestBody(input: RequestInfo | URL, init?: RequestInit): Promise<string | null> {
  if (typeof init?.body === "string") return init.body;
  if (init?.body == null && typeof input !== "string" && !(input instanceof URL)) {
    try {
      return await input.clone().text();
    } catch {
      return null;
    }
  }
  return null;
}

function isRow(value: unknown): value is SandboxRow {
  return typeof value === "object" && value != null && !Array.isArray(value);
}
