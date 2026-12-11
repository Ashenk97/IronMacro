import assert from "node:assert/strict";
import test from "node:test";

import {
  buildReport,
  parseAllure,
  parseMaestroJunit,
  parsePlaywright,
  parseVitest,
  renderBadge,
  renderCoverageTable,
  replaceMarked,
} from "./sync-readme-verification.ts";

const vitest = {
  numPassedTests: 3,
  numFailedTests: 1,
  testResults: [
    {
      name: "D:/IronMacro/packages/db/scripts/math-engines.vitest.ts",
      status: "failed",
      assertionResults: [
        { ancestorTitles: ["barbell plate greedy loader"], title: "uses the 1.25 kg micro plate", status: "passed" },
        { ancestorTitles: ["Epley and Brzycki 1RM boundaries"], title: "returns the load itself at 1 rep", status: "passed" },
        { ancestorTitles: ["7-day bodyweight EMA and true TDEE"], title: "raises true TDEE", status: "failed" },
      ],
    },
    {
      name: "D:/IronMacro/apps/web/lib/batch-scale.vitest.ts",
      status: "passed",
      assertionResults: [
        { ancestorTitles: ["scaleBatch"], title: "rebuilds one serving when the total batch changes", status: "passed" },
      ],
    },
    {
      name: "D:/IronMacro/supabase/rls/cross-user.test.ts",
      status: "passed",
      assertionResults: [{ ancestorTitles: ["RLS"], title: "User A cannot read User B", status: "passed" }],
    },
  ],
};

const playwright = {
  suites: [
    {
      title: "platform.spec.ts",
      file: "apps/web/e2e/platform.spec.ts",
      specs: [
        {
          title: "standalone PWA keeps a logged workout and the supplement stack, then reconciles",
          ok: true,
          tests: [
            { projectName: "desktop-pwa", status: "expected", results: [{ status: "passed" }] },
          ],
        },
        {
          title: "persists a bento reorder across refresh",
          ok: true,
          tests: [{ projectName: "chromium", status: "expected", results: [{ status: "passed" }] }],
        },
        {
          title: "the first-run spotlight and a module guide persist",
          ok: false,
          tests: [{ projectName: "chromium", status: "unexpected", results: [{ status: "failed" }] }],
        },
      ],
      suites: [],
    },
    {
      title: "verification.spec.ts",
      file: "apps/web/e2e/verification.spec.ts",
      specs: [
        {
          title: "Practice Sandbox mutations stay in the browser",
          ok: true,
          tests: [{ projectName: "chromium", status: "expected", results: [{ status: "passed" }] }],
        },
      ],
    },
  ],
};

const junit = `<?xml version="1.0"?>
<testsuites>
  <testsuite name="gym-dead-zone" tests="2">
    <testcase name="gym-dead-zone" classname="flows/assert-recovery.yaml"/>
    <testcase name="gesture-thresholds" classname="flows/assert-row-kept.yaml">
      <failure message="short swipe deleted the set"/>
    </testcase>
  </testsuite>
  <testcase name="barcode-and-rest-alert" classname="flows/scan-barcode.yaml"/>
</testsuites>`;

test("parsers keep suite names, projects, and failures", () => {
  const math = parseVitest(vitest);
  assert.equal(math.length, 5);
  assert.equal(math.filter((item) => item.status === "failed").length, 1);

  const specs = parsePlaywright(playwright);
  assert.deepEqual(
    specs.map((item) => item.project),
    ["desktop-pwa", "chromium", "chromium", "chromium"],
  );
  assert.equal(specs.filter((item) => item.status === "failed").length, 1);

  const flows = parseMaestroJunit(junit);
  assert.equal(flows.length, 3);
  assert.equal(flows[1]?.status, "failed");
  assert.equal(parseAllure({ name: "barcode-and-rest-alert", status: "passed", parameters: [] })[0]?.status, "passed");
});

test("the README rewrite stays inside the markers and is stable", () => {
  const report = buildReport({
    vitest: parseVitest(vitest),
    playwright: parsePlaywright(playwright),
    maestro: parseMaestroJunit(junit),
    verifiedAt: new Date("2026-12-11T17:40:00.000Z"),
  });
  const original = [
    "# Keep me",
    "<!-- QA_BADGES_START -->",
    "old badges",
    "<!-- QA_BADGES_END -->",
    "",
    "Intro stays.",
    "<!-- QA_TABLE_START -->",
    "old table",
    "<!-- QA_TABLE_END -->",
    "",
    "Outro stays.",
  ].join("\n");
  const badges = `<p align="center">badges</p>`;
  const table = renderCoverageTable(report);
  const once = replaceMarked(original, badges, table);
  const twice = replaceMarked(once, badges, table);
  assert.equal(once, twice);
  assert.match(once, /# Keep me/);
  assert.match(once, /Intro stays\./);
  assert.match(once, /Outro stays\./);
  assert.doesNotMatch(once, /old badges|old table/);
  assert.match(table, /Last verified 2026-12-11 17:40 UTC/);
  assert.match(table, /Batch prep reverse-scaling/);
  assert.match(table, /✅ Automated \(1\/1\)/);
  assert.match(table, /Adaptive TDEE[\s\S]*❌ Failed \(0\/1\)/);
  assert.match(table, /Spotlight tutorials[\s\S]*❌ Failed \(0\/1\)/);
  assert.match(table, /Swipe gesture thresholds[\s\S]*❌ Failed \(0\/1\)/);
  assert.match(table, /Barcode lookup[\s\S]*✅ Automated \(1\/1\)/);
  assert.match(renderBadge("VITEST 4/5", "fail"), /#EF4444/);
  assert.match(renderBadge("VITEST 0/0", "degraded"), /#F59E0B/);
  assert.match(renderBadge("COVERAGE 100%", "pass"), /#3B82F6/);
  assert.match(renderBadge("VITEST 4/5", "pass"), /#000000/);
  assert.match(renderBadge("VITEST 4/5", "pass"), /#27272A/);
  assert.match(renderBadge("VITEST 4/5", "pass"), /JetBrains Mono/);
});
