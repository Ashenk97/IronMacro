import { createHmac } from "node:crypto";

import type { QaProfile } from "../factories/profiles.ts";

export interface SessionCookie {
  name: string;
  value: string;
  url: string;
  httpOnly: boolean;
  sameSite: "Lax";
}

export interface AuthenticatedSession {
  profile: QaProfile;
  accessToken: string;
  cookie: SessionCookie;
  storageState: {
    cookies: SessionCookie[];
    origins: { origin: string; localStorage: { name: string; value: string }[] }[];
  };
}

/** Cookie name Supabase SSR derives from the project host. `127.0.0.1` becomes `sb-127-auth-token`. */
export function supabaseAuthCookieName(supabaseUrl: string): string {
  const host = new URL(supabaseUrl).hostname;
  const ref = host.split(".")[0] || "local";
  return `sb-${ref}-auth-token`;
}

export function createAuthenticatedSession(input: {
  profile: QaProfile;
  origin: string;
  supabaseUrl: string;
  jwtSecret?: string;
}): AuthenticatedSession {
  const accessToken = input.jwtSecret
    ? signSession(input.profile, input.jwtSecret)
    : unsignedSession(input.profile);
  const cookie: SessionCookie = {
    name: supabaseAuthCookieName(input.supabaseUrl),
    value: JSON.stringify({
      access_token: accessToken,
      refresh_token: `qa-refresh-${input.profile.testRunId}`,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: 2_000_000_000,
      user: {
        id: input.profile.id,
        aud: "authenticated",
        role: input.profile.role,
        email: input.profile.email,
      },
    }),
    url: input.origin,
    httpOnly: false,
    sameSite: "Lax",
  };
  return {
    profile: input.profile,
    accessToken,
    cookie,
    storageState: { cookies: [cookie], origins: [] },
  };
}

export function signSession(profile: QaProfile, secret: string): string {
  const now = 1_700_000_000;
  return signHs256(
    {
      aud: "authenticated",
      iss: "supabase",
      iat: now,
      exp: now + 60 * 60,
      sub: profile.id,
      role: profile.role,
      email: profile.email,
      test_run_id: profile.testRunId,
    },
    secret,
  );
}

function unsignedSession(profile: QaProfile): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "none", typ: "JWT" })}.${encode({
    sub: profile.id,
    role: profile.role,
    email: profile.email,
    test_run_id: profile.testRunId,
  })}.qa`;
}

function signHs256(claims: Record<string, unknown>, secret: string): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
  const signature = createHmac("sha256", secret).update(unsigned).digest("base64url");
  return `${unsigned}.${signature}`;
}

export function readJwtPayload(token: string): Record<string, unknown> {
  const payload = token.split(".")[1];
  if (!payload) throw new Error("Session token is missing a payload.");
  return JSON.parse(Buffer.from(payload, "base64url").toString()) as Record<string, unknown>;
}
