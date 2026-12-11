import { describe, expect, it } from "vitest";

import { createProfiles } from "../factories/index.ts";
import { createAuthenticatedSession, readJwtPayload, supabaseAuthCookieName } from "../fixtures/session.ts";

describe("authenticated session injector", () => {
  it("stores a signed subject for the profile on the app origin", () => {
    const profile = createProfiles("qa_session_1", 1)[0];
    if (!profile) throw new Error("profile missing");
    const session = createAuthenticatedSession({
      profile,
      origin: "http://127.0.0.1:3100",
      supabaseUrl: "http://127.0.0.1:54321",
      jwtSecret: "test-secret",
    });

    expect(session.cookie.name).toBe("sb-127-auth-token");
    expect(session.cookie.name).toBe(supabaseAuthCookieName("http://127.0.0.1:54321"));
    expect(session.cookie.url).toBe("http://127.0.0.1:3100");
    expect(readJwtPayload(session.accessToken)).toMatchObject({
      sub: profile.id,
      email: profile.email,
      test_run_id: profile.testRunId,
      role: "authenticated",
    });
    expect(session.storageState.cookies).toHaveLength(1);
  });
});
