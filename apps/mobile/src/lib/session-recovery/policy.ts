import { accessTokenExpired } from "./jwt.ts";

export const QUEUED_HEADER = "x-ironmacro-queued";
export const OFFLINE_SAVED = "Saved on this device. It will sync when you're back online.";

export interface HeldSession {
  accessToken: string;
  expiresAt: number;
}

/**
 * An offline device with an expired access token still has a refresh token.
 * That is not a sign-out. A voluntary sign-out and a real online rejection are.
 */
export function shouldHoldSession(input: {
  online: boolean;
  voluntary: boolean;
  session: HeldSession | null;
  nowMs: number;
}): boolean {
  if (input.voluntary || input.online || !input.session) return false;
  if (input.session.expiresAt * 1000 <= input.nowMs) return true;
  return accessTokenExpired(input.session.accessToken, input.nowMs);
}

export function isRefreshRequest(url: string): boolean {
  return url.includes("/auth/v1/token") && url.includes("grant_type=refresh_token");
}

/** Profile, meal, and other PostgREST writes. Auth calls are never replayed. */
export function isManualWrite(method: string, url: string): boolean {
  const verb = method.toUpperCase();
  if (verb !== "POST" && verb !== "PATCH" && verb !== "PUT" && verb !== "DELETE") return false;
  if (url.includes("/auth/v1/")) return false;
  return url.includes("/rest/v1/");
}

export function queuedResponse(method: string, body: string | null): Response {
  return new Response(queuedPayload(method, body), {
    status: method.toUpperCase() === "POST" ? 201 : 200,
    headers: {
      "content-type": "application/json",
      [QUEUED_HEADER]: "1",
    },
  });
}

function queuedPayload(method: string, body: string | null): string {
  if (method.toUpperCase() === "DELETE" || !body) return "[]";
  try {
    const parsed = JSON.parse(body) as unknown;
    return JSON.stringify(Array.isArray(parsed) ? parsed : [parsed]);
  } catch {
    return "[]";
  }
}
