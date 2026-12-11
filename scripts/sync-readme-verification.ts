import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Reads qa-results/ and rewrites only the README regions between
 * QA_BADGES_* and QA_TABLE_* markers.
 *
 * Expected inputs:
 *   qa-results/vitest-results.json      Vitest JSON reporter
 *   qa-results/playwright-results.json  Playwright JSON reporter
 *   qa-results/maestro-junit.xml        Maestro JUnit, or
 *   qa-results/**\/*-result.json         Allure results when the JUnit file is absent
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RESULTS = path.join(ROOT, "qa-results");
const BADGES = path.join(ROOT, "docs", "badges");
const README = path.join(ROOT, "README.md");

const PASS = "#3B82F6";
const DEGRADED = "#F59E0B";
const FAIL = "#EF4444";
const CANVAS = "#000000";
const HAIRLINE = "#27272A";

type Status = "passed" | "failed" | "skipped";
type Source = "vitest" | "playwright" | "maestro";
type Tone = "pass" | "degraded" | "fail";

export interface CaseResult {
  source: Source;
  id: string;
  title: string;
  suite: string;
  file: string;
  project: string;
  status: Status;
}

interface Track {
  id: string;
  source: Source;
  feature: string;
  spec: string;
  match: RegExp;
}

interface Tally {
  passed: number;
  failed: number;
  skipped: number;
  total: number;
  files: string[];
  projects: string[];
}

interface Report {
  cases: CaseResult[];
  tracks: { track: Track; tally: Tally }[];
  sources: Record<Source, "ok" | "missing">;
  verifiedAt: Date | null;
  vitestSuites: { passed: number; total: number };
  playwrightProjects: string[];
}

const TRACKS: Track[] = [
  {
    id: "batch",
    source: "vitest",
    feature: "Batch prep reverse-scaling",
    spec: "apps/web/lib/batch-scale.vitest.ts",
    match: /batch-scale|reverse-scal|reverse-edit|per-jar|total batch/,
  },
  {
    id: "loader",
    source: "vitest",
    feature: "Barbell loader",
    spec: "packages/db/scripts/barbell-loader.test.ts",
    match: /barbell-loader|barbell plate|greedy loader|sleeve/,
  },
  {
    id: "onerm",
    source: "vitest",
    feature: "1RM (Epley / Brzycki)",
    spec: "packages/db/scripts/math-engines.vitest.ts",
    match: /personal-records|epley|brzycki|1rm|one-rep/,
  },
  {
    id: "tdee",
    source: "vitest",
    feature: "Adaptive TDEE",
    spec: "packages/db/scripts/adaptive-tdee.test.ts",
    match: /adaptive-tdee|true tdee|\btdee\b|weekly check-in/,
  },
  {
    id: "rls",
    source: "vitest",
    feature: "Row level security",
    spec: "supabase/rls/cross-user.test.ts",
    match: /row level|cross-user|\brls\b|supabase\/rls/,
  },
  {
    id: "offline",
    source: "playwright",
    feature: "Offline service worker sync",
    spec: "apps/web/e2e/platform.spec.ts",
    match: /offline|service worker|then reconciles|logged workout and the supplement/,
  },
  {
    id: "bento",
    source: "playwright",
    feature: "Bento grid layout persistence",
    spec: "apps/web/e2e/platform.spec.ts",
    match: /bento/,
  },
  {
    id: "sandbox",
    source: "playwright",
    feature: "Sandbox mode isolation",
    spec: "apps/web/e2e/verification.spec.ts",
    match: /sandbox/,
  },
  {
    id: "spotlight",
    source: "playwright",
    feature: "Spotlight tutorials",
    spec: "apps/web/e2e/platform.spec.ts",
    match: /spotlight|module guide|first-run/,
  },
  {
    id: "dead-zone",
    source: "maestro",
    feature: "ADB offline dead-zone recovery",
    spec: "qa-suite/android/flows/assert-recovery.yaml",
    match: /dead-zone|gym-dead|assert-recovery|offline-log/,
  },
  {
    id: "swipe",
    source: "maestro",
    feature: "Swipe gesture thresholds",
    spec: "qa-suite/android/flows/assert-row-kept.yaml",
    match: /gesture-threshold|assert-row|swipe/,
  },
  {
    id: "barcode",
    source: "maestro",
    feature: "Barcode lookup",
    spec: "qa-suite/android/flows/scan-barcode.yaml",
    match: /barcode|scan-barcode|\bupc\b/,
  },
  {
    id: "rest",
    source: "maestro",
    feature: "Background rest notifications",
    spec: "qa-suite/android/flows/start-rest.yaml",
    match: /start-rest|rest alert|rest-notification|background rest|\brest\b/,
  },
];

export function parseVitest(raw: unknown): CaseResult[] {
  const document = asRecord(raw);
  const suites = Array.isArray(document?.testResults) ? document.testResults : [];
  const cases: CaseResult[] = [];
  for (const suite of suites) {
    const file = stringField(suite, "name");
    const assertions = Array.isArray(asRecord(suite)?.assertionResults) ? asRecord(suite)?.assertionResults : [];
    if (!Array.isArray(assertions) || assertions.length === 0) {
      cases.push(makeCase("vitest", file, file, "suite", "", mapStatus(stringField(suite, "status"))));
      continue;
    }
    for (const assertion of assertions) {
      const record = asRecord(assertion);
      const ancestors = Array.isArray(record?.ancestorTitles) ? record.ancestorTitles.map(String) : [];
      const title = stringField(assertion, "title") || stringField(assertion, "fullName");
      cases.push(
        makeCase(
          "vitest",
          file,
          title,
          ancestors.join(" "),
          "",
          mapStatus(stringField(assertion, "status")),
        ),
      );
    }
  }
  return cases;
}

export function parsePlaywright(raw: unknown): CaseResult[] {
  const document = asRecord(raw);
  const suites = Array.isArray(document?.suites) ? document.suites : [];
  const cases: CaseResult[] = [];
  for (const suite of suites) walkPlaywright(suite, "", cases);
  return cases;
}

export function parseMaestroJunit(xml: string): CaseResult[] {
  const cases: CaseResult[] = [];
  const pattern = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  for (const match of xml.matchAll(pattern)) {
    const attrs = match[1] ?? "";
    const body = match[2] ?? "";
    const name = attr(attrs, "name");
    const classname = attr(attrs, "classname");
    let status: Status = "passed";
    if (/<failure\b|<error\b/.test(body)) status = "failed";
    else if (/<skipped\b/.test(body)) status = "skipped";
    cases.push(makeCase("maestro", classname || name, name, classname, "", status));
  }
  return cases;
}

export function parseAllure(raw: unknown): CaseResult[] {
  const record = asRecord(raw);
  if (!record) return [];
  const name = stringField(raw, "name");
  const flow = allureParam(record, "flow");
  return [makeCase("maestro", flow || name, name, flow, "", mapStatus(stringField(raw, "status")))];
}

export function buildReport(input: {
  vitest: CaseResult[] | null;
  playwright: CaseResult[] | null;
  maestro: CaseResult[] | null;
  verifiedAt: Date | null;
}): Report {
  const cases = [...(input.vitest ?? []), ...(input.playwright ?? []), ...(input.maestro ?? [])];
  const tracks = TRACKS.map((track) => ({
    track,
    tally: tally(cases.filter((item) => item.source === track.source && matches(item, track))),
  }));
  const playwrightProjects = [
    ...new Set(cases.filter((item) => item.source === "playwright" && item.project).map((item) => item.project)),
  ].sort();
  return {
    cases,
    tracks,
    sources: {
      vitest: input.vitest ? "ok" : "missing",
      playwright: input.playwright ? "ok" : "missing",
      maestro: input.maestro ? "ok" : "missing",
    },
    verifiedAt: input.verifiedAt,
    vitestSuites: suiteTally(input.vitest ?? []),
    playwrightProjects,
  };
}

export function renderBadge(label: string, tone: Tone): string {
  const width = Math.max(148, label.length * 8 + 28);
  const fill = tone === "pass" ? PASS : tone === "fail" ? FAIL : DEGRADED;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="28" viewBox="0 0 ${width} 28" role="img" aria-label="${escapeXml(label)}">
  <rect x="0.5" y="0.5" width="${width - 1}" height="27" fill="${CANVAS}" stroke="${HAIRLINE}" stroke-width="1"/>
  <text x="${width / 2}" y="18" text-anchor="middle" fill="${fill}" font-family="JetBrains Mono, ui-monospace, monospace" font-size="11">${escapeXml(label)}</text>
</svg>
`;
}

export function renderBadgeStrip(report: Report): string {
  const vitest = tally(report.cases.filter((item) => item.source === "vitest" && TRACKS.some((track) => track.source === "vitest" && matches(item, track))));
  const playwright = tally(report.cases.filter((item) => item.source === "playwright" && TRACKS.some((track) => track.source === "playwright" && matches(item, track))));
  const maestro = tally(report.cases.filter((item) => item.source === "maestro" && TRACKS.some((track) => track.source === "maestro" && matches(item, track))));
  const overall = tally(unique(report.cases));
  const badges = [
    ["vitest.svg", fractionLabel("VITEST", vitest), toneFor(vitest, report.sources.vitest)],
    ["playwright.svg", fractionLabel("PLAYWRIGHT", playwright), toneFor(playwright, report.sources.playwright)],
    ["android-maestro.svg", fractionLabel("MAESTRO", maestro), toneFor(maestro, report.sources.maestro)],
    ["overall-coverage.svg", coverageLabel(overall, report), toneFor(overall, overallSource(report))],
  ] as const;
  mkdirSync(BADGES, { recursive: true });
  for (const [file, label, tone] of badges) {
    writeFileSync(path.join(BADGES, file), renderBadge(label, tone));
  }
  return `<p align="center">
  <img src="./docs/badges/vitest.svg" alt="${escapeHtml(fractionLabel("VITEST", vitest))}" height="28">
  <img src="./docs/badges/playwright.svg" alt="${escapeHtml(fractionLabel("PLAYWRIGHT", playwright))}" height="28">
  <img src="./docs/badges/android-maestro.svg" alt="${escapeHtml(fractionLabel("MAESTRO", maestro))}" height="28">
  <img src="./docs/badges/overall-coverage.svg" alt="${escapeHtml(coverageLabel(overall, report))}" height="28">
</p>`;
}

export function renderCoverageTable(report: Report): string {
  const when = report.verifiedAt ? formatUtc(report.verifiedAt) : "no reports in qa-results";
  const projects = report.playwrightProjects.length > 0 ? report.playwrightProjects.join(", ") : "chromium, desktop-pwa";
  const lines = [
    `> Last verified ${when} · Vitest suites ${report.vitestSuites.passed}/${report.vitestSuites.total} · Playwright projects ${projects}`,
    "",
    "| Feature | Suite | Passed | Failed | Spec | Status |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const row of report.tracks) {
    const { track, tally: count } = row;
    const files = count.files.length > 0 ? count.files : [track.spec];
    lines.push(
      `| ${track.feature} | ${suiteLabel(track, count)} | ${count.passed} | ${count.failed} | ${files.map(markdownLink).join(", ")} | ${statusLabel(count, report.sources[track.source])} |`,
    );
  }
  lines.push("");
  lines.push("Blue badges are a clean run. Amber means a report is missing or a case was skipped. Red means a case failed.");
  return lines.join("\n");
}

export function replaceMarked(markdown: string, badges: string, table: string): string {
  return replaceBlock(replaceBlock(markdown, "QA_BADGES", badges), "QA_TABLE", table);
}

function main(): void {
  const loaded = loadResults(RESULTS);
  const report = buildReport({
    vitest: loaded.vitest,
    playwright: loaded.playwright,
    maestro: loaded.maestro,
    verifiedAt: loaded.verifiedAt,
  });
  const markdown = readFileSync(README, "utf8");
  const next = replaceMarked(markdown, renderBadgeStrip(report), renderCoverageTable(report));
  writeFileSync(README, next);
  const totals = tally(unique(report.cases));
  console.log(
    `docs:sync-qa wrote ${totals.passed} passed, ${totals.failed} failed, ${totals.skipped} skipped across ${report.sources.vitest}/${report.sources.playwright}/${report.sources.maestro} sources.`,
  );
}

function loadResults(directory: string): {
  vitest: CaseResult[] | null;
  playwright: CaseResult[] | null;
  maestro: CaseResult[] | null;
  verifiedAt: Date | null;
} {
  const times: number[] = [];
  const vitestPath = path.join(directory, "vitest-results.json");
  const playwrightPath = path.join(directory, "playwright-results.json");
  const junitPath = path.join(directory, "maestro-junit.xml");
  const vitest = readJson(vitestPath, times);
  const playwright = readJson(playwrightPath, times);
  let maestro: CaseResult[] | null = null;
  if (exists(junitPath)) {
    times.push(statSync(junitPath).mtimeMs);
    maestro = parseMaestroJunit(readFileSync(junitPath, "utf8"));
  } else {
    const allure = listAllure(directory);
    if (allure.length > 0) {
      maestro = allure.flatMap((file) => {
        times.push(statSync(file).mtimeMs);
        return parseAllure(JSON.parse(readFileSync(file, "utf8")) as unknown);
      });
    }
  }
  return {
    vitest: vitest ? parseVitest(vitest) : null,
    playwright: playwright ? parsePlaywright(playwright) : null,
    maestro,
    verifiedAt: times.length > 0 ? new Date(Math.max(...times)) : null,
  };
}

function readJson(file: string, times: number[]): unknown | null {
  if (!exists(file)) return null;
  times.push(statSync(file).mtimeMs);
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

function listAllure(directory: string): string[] {
  if (!exists(directory)) return [];
  const found: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...listAllure(full));
    else if (entry.isFile() && entry.name.endsWith("-result.json")) found.push(full);
  }
  return found.sort();
}

function walkPlaywright(suite: unknown, inheritedFile: string, cases: CaseResult[]): void {
  const record = asRecord(suite);
  if (!record) return;
  const file = stringField(suite, "file") || inheritedFile;
  const specs = Array.isArray(record.specs) ? record.specs : [];
  for (const spec of specs) {
    const title = stringField(spec, "title");
    const tests = Array.isArray(asRecord(spec)?.tests) ? asRecord(spec)?.tests : [];
    if (!Array.isArray(tests)) continue;
    for (const test of tests) {
      const results = Array.isArray(asRecord(test)?.results) ? asRecord(test)?.results : [];
      const latest = Array.isArray(results) ? results.at(-1) : undefined;
      const project = stringField(test, "projectName");
      if (project && !/^(chromium|desktop-pwa|web)$/.test(project)) continue;
      cases.push(
        makeCase(
          "playwright",
          file,
          title,
          stringField(suite, "title"),
          project,
          mapPlaywright(stringField(test, "status"), stringField(latest, "status"), asRecord(spec)?.ok === false),
        ),
      );
    }
  }
  const children = Array.isArray(record.suites) ? record.suites : [];
  for (const child of children) walkPlaywright(child, file, cases);
}

function makeCase(source: Source, file: string, title: string, suite: string, project: string, status: Status): CaseResult {
  const relative = repoRelative(file);
  return {
    source,
    id: `${source}:${relative}:${suite}:${title}:${project}`,
    title,
    suite,
    file: relative,
    project,
    status,
  };
}

function matches(item: CaseResult, track: Track): boolean {
  const haystack = `${item.file} ${item.suite} ${item.title}`.toLowerCase();
  return track.match.test(haystack);
}

function tally(cases: CaseResult[]): Tally {
  const files = [...new Set(cases.map((item) => item.file).filter(Boolean))].sort();
  const projects = [...new Set(cases.map((item) => item.project).filter(Boolean))].sort();
  return {
    passed: cases.filter((item) => item.status === "passed").length,
    failed: cases.filter((item) => item.status === "failed").length,
    skipped: cases.filter((item) => item.status === "skipped").length,
    total: cases.length,
    files,
    projects,
  };
}

function suiteTally(cases: CaseResult[]): { passed: number; total: number } {
  const byFile = new Map<string, Status>();
  for (const item of cases) {
    const previous = byFile.get(item.file);
    if (item.status === "failed" || previous == null) byFile.set(item.file, item.status);
    else if (previous !== "failed" && item.status === "skipped") byFile.set(item.file, "skipped");
  }
  const total = byFile.size;
  const passed = [...byFile.values()].filter((status) => status === "passed").length;
  return { passed, total };
}

function toneFor(count: Tally, source: "ok" | "missing"): Tone {
  if (count.failed > 0) return "fail";
  if (source === "missing" || count.total === 0 || count.skipped > 0) return "degraded";
  return "pass";
}

function overallSource(report: Report): "ok" | "missing" {
  return report.sources.vitest === "ok" && report.sources.playwright === "ok" && report.sources.maestro === "ok"
    ? "ok"
    : "missing";
}

function fractionLabel(name: string, count: Tally): string {
  return `${name} ${count.passed}/${count.total}`;
}

function coverageLabel(count: Tally, report: Report): string {
  if (count.total === 0 || overallSource(report) === "missing") return "COVERAGE —";
  const percent = Math.round((count.passed / count.total) * 100);
  return `COVERAGE ${percent}%`;
}

function statusLabel(count: Tally, source: "ok" | "missing"): string {
  if (source === "missing" || count.total === 0) return "❌ Failed (0/0)";
  if (count.failed > 0 || count.skipped > 0) return `❌ Failed (${count.passed}/${count.total})`;
  return `✅ Automated (${count.passed}/${count.total})`;
}

function suiteLabel(track: Track, count: Tally): string {
  if (track.source === "playwright" && count.projects.length > 0) return `Playwright · ${count.projects.join(", ")}`;
  if (track.source === "playwright") return "Playwright";
  if (track.source === "maestro") return "Maestro";
  return "Vitest";
}

function markdownLink(file: string): string {
  const label = file.split("/").at(-1) ?? file;
  return `[${label}](${file})`;
}

function replaceBlock(markdown: string, name: string, body: string): string {
  const start = `<!-- ${name}_START -->`;
  const end = `<!-- ${name}_END -->`;
  const pattern = new RegExp(`${escapeRegExp(start)}[\\s\\S]*?${escapeRegExp(end)}`);
  if (!pattern.test(markdown)) throw new Error(`README.md is missing ${start} / ${end}.`);
  return markdown.replace(pattern, `${start}\n${body.trim()}\n${end}`);
}

function repoRelative(file: string): string {
  const normalized = file.replaceAll("\\", "/");
  const root = ROOT.replaceAll("\\", "/");
  if (normalized.startsWith(`${root}/`)) return normalized.slice(root.length + 1);
  for (const marker of ["/apps/", "/packages/", "/qa-suite/", "/supabase/"]) {
    const index = normalized.lastIndexOf(marker);
    if (index >= 0) return normalized.slice(index + 1);
  }
  return normalized;
}

function mapStatus(status: string): Status {
  const value = status.toLowerCase();
  if (value === "passed" || value === "pass" || value === "expected") return "passed";
  if (value === "pending" || value === "skipped" || value === "todo" || value === "disabled") return "skipped";
  if (!value) return "skipped";
  return "failed";
}

function mapPlaywright(testStatus: string, resultStatus: string, specFailed: boolean): Status {
  const result = resultStatus.toLowerCase();
  if (result === "skipped") return "skipped";
  if (result === "passed") return "passed";
  if (result === "failed" || result === "timedout" || result === "interrupted") return "failed";
  if (testStatus.toLowerCase() === "skipped") return "skipped";
  if (specFailed || testStatus.toLowerCase() === "unexpected") return "failed";
  return "passed";
}

function allureParam(record: Record<string, unknown>, name: string): string {
  const parameters = Array.isArray(record.parameters) ? record.parameters : [];
  for (const parameter of parameters) {
    if (stringField(parameter, "name") === name) return stringField(parameter, "value");
  }
  return "";
}

function formatUtc(date: Date): string {
  const iso = date.toISOString();
  return `${iso.slice(0, 16).replace("T", " ")} UTC`;
}

function exists(file: string): boolean {
  try {
    return statSync(file).isFile() || statSync(file).isDirectory();
  } catch {
    return false;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}

function stringField(value: unknown, key: string): string {
  const record = asRecord(value);
  const field = record?.[key];
  return typeof field === "string" ? field : "";
}

function attr(source: string, name: string): string {
  const match = source.match(new RegExp(`${name}="([^"]*)"`));
  return match?.[1] ?? "";
}

function unique(cases: CaseResult[]): CaseResult[] {
  const seen = new Set<string>();
  return cases.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function escapeHtml(value: string): string {
  return escapeXml(value);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const invokedDirectly = process.argv[1] != null && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
