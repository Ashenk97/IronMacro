import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";

const NOTED_TABLES = ["workout_logs", "workout_sets", "meal_logs", "body_measurements"] as const;

export interface TrackedRow {
  table: string;
  id: string | number;
}

export interface TestRun {
  id: string;
  file: string;
  title: string;
  worker: number;
  rows: TrackedRow[];
  users: string[];
  finished: boolean;
  track(table: string, id: string | number): void;
  trackUser(email: string): void;
}

export interface CleanupReport {
  testRunId: string;
  skipped: boolean;
  requests: string[];
}

interface CleanupOptions {
  request?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

const active = new AsyncLocalStorage<TestRun>();

export function qaNote(testRunId: string): string {
  return `qa:${testRunId}`;
}

export function beginTestRun(input: { file: string; title: string; worker: number }): TestRun {
  const scope = process.env.QA_RUN_ID ?? String(process.pid);
  const digest = createHash("sha256").update(`${scope}\0${input.worker}\0${input.file}\0${input.title}`).digest("hex").slice(0, 12);
  const run: TestRun = {
    id: `qa_${scope}_${input.worker}_${digest}`,
    file: input.file,
    title: input.title,
    worker: input.worker,
    rows: [],
    users: [],
    finished: false,
    track(table, id) {
      this.rows.push({ table, id });
    },
    trackUser(email) {
      if (!email.endsWith("@qa.ironmacro.test") || !email.includes(compact(this.id))) return;
      this.users.push(email);
    },
  };
  active.enterWith(run);
  return run;
}

export function currentTestRun(): TestRun | undefined {
  return active.getStore();
}

export async function finishTestRun(run: TestRun | undefined = currentTestRun(), options?: CleanupOptions): Promise<CleanupReport> {
  if (!run || run.finished) {
    return { testRunId: run?.id ?? "", skipped: true, requests: [] };
  }
  run.finished = true;
  return cleanupTestRun(run, options);
}

export async function cleanupTestRun(run: TestRun, options: CleanupOptions = {}): Promise<CleanupReport> {
  const env = options.env ?? process.env;
  const url = env.QA_SUPABASE_URL?.replace(/\/$/, "");
  const key = env.QA_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { testRunId: run.id, skipped: true, requests: [] };
  assertTestProject(url, env);

  const request = options.request ?? fetch;
  const note = qaNote(run.id);
  const requests: string[] = [];
  const headers = {
    apikey: key,
    authorization: `Bearer ${key}`,
    prefer: "return=minimal",
  };

  for (const table of NOTED_TABLES) {
    requests.push(await remove(request, url, headers, `${table}?notes=eq.${encodeURIComponent(note)}`));
  }

  for (const row of run.rows) {
    const noted = (NOTED_TABLES as readonly string[]).includes(row.table);
    const filter = noted
      ? `${row.table}?id=eq.${encodeURIComponent(String(row.id))}&notes=eq.${encodeURIComponent(note)}`
      : `${row.table}?id=eq.${encodeURIComponent(String(row.id))}`;
    requests.push(await remove(request, url, headers, filter));
  }

  for (const email of run.users) {
    requests.push(await removeAuthUser(request, url, headers, email));
  }

  return { testRunId: run.id, skipped: false, requests };
}

export function assertTestProject(url: string, env: NodeJS.ProcessEnv = process.env): void {
  const host = new URL(url).hostname;
  if (/prod/.test(host) || /production/.test(url)) {
    throw new Error(`Refusing to clean ${url}. qa-suite only deletes rows on a test project.`);
  }
  const local = host === "127.0.0.1" || host === "localhost";
  if (!local && env.QA_SUPABASE_TEST_PROJECT !== "1") {
    throw new Error("Set QA_SUPABASE_TEST_PROJECT=1 to clean a dedicated non-local Supabase test project.");
  }
}

async function remove(request: typeof fetch, url: string, headers: Record<string, string>, query: string): Promise<string> {
  const target = `${url}/rest/v1/${query}`;
  const response = await request(target, { method: "DELETE", headers });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Cleanup failed for ${target}: ${response.status}`);
  }
  return `DELETE ${target}`;
}

async function removeAuthUser(
  request: typeof fetch,
  url: string,
  headers: Record<string, string>,
  email: string,
): Promise<string> {
  const listed = await request(`${url}/auth/v1/admin/users?filter=${encodeURIComponent(email)}`, { headers });
  if (!listed.ok) return `SKIP auth ${email}`;
  const body = (await listed.json()) as { users?: { id?: string; email?: string }[] };
  const user = body.users?.find((entry) => entry.email === email);
  if (!user?.id) return `SKIP auth ${email}`;
  const target = `${url}/auth/v1/admin/users/${user.id}`;
  const response = await request(target, { method: "DELETE", headers });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Cleanup failed for ${target}: ${response.status}`);
  }
  return `DELETE ${target}`;
}

function compact(testRunId: string): string {
  return testRunId.replace(/[^a-zA-Z0-9]/g, "").slice(-24);
}
