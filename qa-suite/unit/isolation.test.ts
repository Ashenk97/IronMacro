import { afterEach, describe, expect, it } from "vitest";

import { beginTestRun, cleanupTestRun, qaNote } from "../fixtures/isolation.ts";

const env = {
  QA_SUPABASE_URL: "http://127.0.0.1:54321",
  QA_SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
} as NodeJS.ProcessEnv;

afterEach(() => {
  delete process.env.QA_SUPABASE_URL;
  delete process.env.QA_SUPABASE_SERVICE_ROLE_KEY;
});

describe("test run isolation", () => {
  it("cleans only the rows tagged with this test_run_id", async () => {
    const alpha = beginTestRun({ file: "alpha.test.ts", title: "alpha", worker: 1 });
    const beta = beginTestRun({ file: "beta.test.ts", title: "beta", worker: 2 });
    alpha.track("meal_logs", 41);
    beta.track("workout_logs", 88);
    alpha.trackUser(alphaEmail(alpha.id));

    const calls: string[] = [];
    const request = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/auth/v1/admin/users?")) {
        return new Response(JSON.stringify({ users: [{ id: "user-alpha", email: alphaEmail(alpha.id) }] }), { status: 200 });
      }
      return new Response(null, { status: 204 });
    };

    await cleanupTestRun(alpha, { request, env });
    await cleanupTestRun(beta, { request, env });

    const alphaNote = encodeURIComponent(qaNote(alpha.id));
    const betaNote = encodeURIComponent(qaNote(beta.id));
    expect(alpha.id).not.toBe(beta.id);
    expect(calls.some((call) => call.includes(alphaNote) && call.includes("meal_logs"))).toBe(true);
    expect(calls.some((call) => call.includes(betaNote) && call.includes("workout_logs"))).toBe(true);
    expect(calls.filter((call) => call.includes("meal_logs") && call.includes(betaNote) && call.includes("id=eq."))).toEqual([]);
    expect(calls.filter((call) => call.includes(alphaNote) && call.includes("id=eq.88"))).toEqual([]);
    expect(calls.some((call) => call === "DELETE http://127.0.0.1:54321/auth/v1/admin/users/user-alpha")).toBe(true);
  });

  it("refuses to clean a production host", async () => {
    const run = beginTestRun({ file: "guard.test.ts", title: "guard", worker: 0 });
    await expect(
      cleanupTestRun(run, {
        env: { QA_SUPABASE_URL: "https://prod.supabase.co", QA_SUPABASE_SERVICE_ROLE_KEY: "secret" },
        request: async () => new Response(null, { status: 204 }),
      }),
    ).rejects.toThrow(/test project/);
  });

  it("skips cleanup when the test project is not configured", async () => {
    const run = beginTestRun({ file: "offline.test.ts", title: "offline", worker: 0 });
    const report = await cleanupTestRun(run, { env: {} });
    expect(report.skipped).toBe(true);
    expect(report.requests).toEqual([]);
  });
});

function alphaEmail(testRunId: string): string {
  return `user-A.${testRunId.replace(/[^a-zA-Z0-9]/g, "").slice(-24)}@qa.ironmacro.test`;
}
