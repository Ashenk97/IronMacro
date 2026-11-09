import { accessTokenExpired } from "./jwt.ts";

export interface PersistedAuthSession {
  userId: string;
  email: string | null;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export function authStorageKey(supabaseUrl: string): string {
  const host = new URL(supabaseUrl).hostname.split(".")[0] || "auth";
  return `sb-${host}-auth-token`;
}

export function parsePersistedSession(raw: string | null): PersistedAuthSession | null {
  if (!raw) return null;
  try {
    return sessionFrom(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function persistedSessionExpired(session: PersistedAuthSession, nowMs: number): boolean {
  if (session.expiresAt * 1000 <= nowMs) return true;
  return accessTokenExpired(session.accessToken, nowMs);
}

function sessionFrom(value: unknown): PersistedAuthSession | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const accessToken = typeof record.access_token === "string" ? record.access_token : null;
  const refreshToken = typeof record.refresh_token === "string" ? record.refresh_token : null;
  const expiresAt = typeof record.expires_at === "number" ? record.expires_at : null;
  const user = record.user;
  if (!accessToken || !refreshToken || expiresAt == null || !user || typeof user !== "object") return null;
  const userRecord = user as Record<string, unknown>;
  const userId = typeof userRecord.id === "string" ? userRecord.id : null;
  if (!userId) return null;
  const email = typeof userRecord.email === "string" ? userRecord.email : null;
  return { userId, email, accessToken, refreshToken, expiresAt };
}
