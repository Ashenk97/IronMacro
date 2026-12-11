import { deterministicUuid } from "./seed.ts";

export interface QaProfile {
  id: string;
  email: string;
  displayName: string;
  role: "authenticated";
  testRunId: string;
}

/** Stable users for one test run. A second run, worker, or process never reuses these ids. */
export function createProfiles(testRunId: string, count = 2): QaProfile[] {
  const size = Math.min(8, Math.max(1, Math.round(count)));
  return Array.from({ length: size }, (_, index) => {
    const slot = String.fromCharCode(65 + index);
    return {
      id: deterministicUuid(`${testRunId}:profile:${slot}`),
      email: `user-${slot}.${compact(testRunId)}@qa.ironmacro.test`,
      displayName: `QA User ${slot}`,
      role: "authenticated" as const,
      testRunId,
    };
  });
}

function compact(testRunId: string): string {
  return testRunId.replace(/[^a-zA-Z0-9]/g, "").slice(-24) || "run";
}
