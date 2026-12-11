import { detectPersonalRecords, remoteIsNewer, type PrType } from "@ironmacro/db";

export type SqlValue = string | number | null;

export interface SqlExecutor {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<{ lastInsertRowId: number }>;
  all<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  transaction<T>(work: () => Promise<T>): Promise<T>;
}

export interface NewSetInput {
  exerciseId: number;
  exerciseName: string;
  weightKg: number;
  reps: number;
  setKind?: "working" | "dropset";
  performedOn: string;
  now: Date;
}

export interface StoredSession {
  localId: string;
  remoteId: number | null;
  performedOn: string;
  startedAt: string;
  title: string | null;
}

export interface StoredSet {
  localId: string;
  sessionLocalId: string;
  remoteId: number | null;
  exerciseId: number;
  exerciseName: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  setKind: "working" | "dropset";
  isPr: boolean;
  prType: "weight" | "reps" | "volume" | "e1rm" | null;
  createdAt: string;
}

export interface DatedWorkoutSet {
  exerciseId: number;
  weightKg: number;
  reps: number;
  performedOn: string;
  remoteId: number | null;
}

export interface QueuedMutation {
  id: number;
  kind: "insert_session" | "insert_set" | "delete_set";
  entityLocalId: string;
  attempts: number;
}

export interface WorkoutStore {
  saveSet(input: NewSetInput): Promise<StoredSet>;
  removeSet(localId: string): Promise<void>;
  importSets(input: {
    performedOn: string;
    startedAt: string;
    sets: readonly Pick<NewSetInput, "exerciseId" | "exerciseName" | "weightKg" | "reps">[];
  }): Promise<void>;
  listToday(performedOn: string): Promise<StoredSet[]>;
  listBetween(start: string, end: string): Promise<DatedWorkoutSet[]>;
  listExerciseHistory(exerciseId: number): Promise<{ weightKg: number; reps: number }[]>;
  sessionByLocalId(localId: string): Promise<StoredSession | null>;
  setByLocalId(localId: string): Promise<StoredSet | null>;
  listPending(limit: number): Promise<QueuedMutation[]>;
  queueState(kind: QueuedMutation["kind"], entityLocalId: string): Promise<"pending" | "error" | "done" | null>;
  pendingCount(): Promise<number>;
  unsyncedSetCount(): Promise<number>;
  errorCount(): Promise<number>;
  assignSessionRemoteId(localId: string, remoteId: number): Promise<void>;
  assignSetRemoteId(localId: string, remoteId: number): Promise<void>;
  markQueue(id: number, state: "pending" | "error" | "done", error: string | null): Promise<void>;
  applyRemoteSession(input: RemoteSession): Promise<"applied" | "ignored">;
  applyRemoteSet(input: RemoteSet): Promise<"applied" | "ignored">;
}

export interface RemoteSession {
  remoteId: number;
  performedOn: string;
  startedAt: string;
  title: string | null;
  updatedAt: string;
}

export interface RemoteSet {
  remoteId: number;
  workoutLogId: number;
  exerciseId: number;
  setNumber: number;
  weightKg: number;
  reps: number;
  setKind: "working" | "dropset";
  updatedAt: string;
}

const SCHEMA = `
pragma foreign_keys = on;

create table if not exists workout_sessions (
  local_id text primary key,
  remote_id integer,
  performed_on text not null,
  started_at text not null,
  title text,
  created_at text not null,
  updated_at text not null
);

create table if not exists workout_sets (
  local_id text primary key,
  session_local_id text not null references workout_sessions (local_id),
  remote_id integer,
  exercise_id integer not null,
  exercise_name text not null,
  set_number integer not null,
  set_kind text not null default 'working',
  weight_kg real not null,
  reps integer not null,
  is_pr integer not null default 0,
  pr_type text,
  created_at text not null,
  updated_at text not null
);

create unique index if not exists workout_sets_position_idx
  on workout_sets (session_local_id, exercise_id, set_number);

create table if not exists sync_queue (
  id integer primary key autoincrement,
  kind text not null,
  entity_local_id text not null,
  state text not null,
  attempts integer not null default 0,
  last_error text,
  created_at text not null
);

create index if not exists sync_queue_state_idx on sync_queue (state, id);
`;

interface SessionRow {
  local_id: string;
  remote_id: number | null;
  performed_on: string;
  started_at: string;
  title: string | null;
  created_at: string;
}

interface SetRow {
  local_id: string;
  session_local_id: string;
  remote_id: number | null;
  exercise_id: number;
  exercise_name: string;
  set_number: number;
  set_kind: string | null;
  weight_kg: number;
  reps: number;
  is_pr: number | null;
  pr_type: string | null;
  created_at: string;
}

interface QueueRow {
  id: number;
  kind: string;
  entity_local_id: string;
  attempts: number;
}

export async function openWorkoutStore(sql: SqlExecutor): Promise<WorkoutStore> {
  await sql.exec(SCHEMA);
  await ensureWorkoutSetColumns(sql);
  return createWorkoutStore(sql);
}

async function ensureWorkoutSetColumns(sql: SqlExecutor): Promise<void> {
  const columns = await sql.all<{ name: string }>("pragma table_info(workout_sets)");
  const names = new Set(columns.map((column) => column.name));
  if (!names.has("set_kind")) {
    await sql.exec("alter table workout_sets add column set_kind text not null default 'working'");
  }
  if (!names.has("is_pr")) {
    await sql.exec("alter table workout_sets add column is_pr integer not null default 0");
  }
  if (!names.has("pr_type")) {
    await sql.exec("alter table workout_sets add column pr_type text");
  }
  if (!names.has("updated_at")) {
    await sql.exec("alter table workout_sets add column updated_at text");
    await sql.exec("update workout_sets set updated_at = created_at where updated_at is null");
  }
  const sessions = await sql.all<{ name: string }>("pragma table_info(workout_sessions)");
  if (!sessions.some((column) => column.name === "updated_at")) {
    await sql.exec("alter table workout_sessions add column updated_at text");
    await sql.exec("update workout_sessions set updated_at = created_at where updated_at is null");
  }
}

export function createWorkoutStore(sql: SqlExecutor): WorkoutStore {
  return {
    saveSet(input) {
      return sql.transaction(() => insertSet(sql, input));
    },
    removeSet(localId) {
      return sql.transaction(() => deleteSet(sql, localId));
    },
    importSets(input) {
      return sql.transaction(async () => {
        if (input.sets.length === 0) return;
        const now = new Date(input.startedAt);
        for (const set of input.sets) {
          await insertSet(sql, {
            ...set,
            performedOn: input.performedOn,
            now,
          });
        }
      });
    },
    async listToday(performedOn) {
      const rows = await sql.all<SetRow>(
        `select local_id, session_local_id, remote_id, exercise_id, exercise_name,
                set_number, set_kind, weight_kg, reps, is_pr, pr_type, created_at
           from workout_sets
          where session_local_id in (
            select local_id from workout_sessions where performed_on = ?
          )
          order by created_at desc, rowid desc`,
        [performedOn],
      );
      return rows.map(toSet);
    },
    async listExerciseHistory(exerciseId) {
      const rows = await sql.all<{ weight_kg: number; reps: number }>(
        `select weight_kg, reps
           from workout_sets
          where exercise_id = ?
          order by created_at asc`,
        [exerciseId],
      );
      return rows.map((row) => ({
        weightKg: Number(row.weight_kg),
        reps: Number(row.reps),
      }));
    },
    async listBetween(start, end) {
      const rows = await sql.all<{
        exercise_id: number;
        weight_kg: number;
        reps: number;
        performed_on: string;
        remote_id: number | null;
      }>(
        `select s.exercise_id, s.weight_kg, s.reps, sess.performed_on, s.remote_id
           from workout_sets s
           join workout_sessions sess on sess.local_id = s.session_local_id
          where sess.performed_on >= ? and sess.performed_on <= ?
          order by sess.performed_on, s.created_at`,
        [start, end],
      );
      return rows.map((row) => ({
        exerciseId: Number(row.exercise_id),
        weightKg: Number(row.weight_kg),
        reps: Number(row.reps),
        performedOn: row.performed_on,
        remoteId: row.remote_id == null ? null : Number(row.remote_id),
      }));
    },
    async sessionByLocalId(localId) {
      const rows = await sql.all<SessionRow>(
        `select local_id, remote_id, performed_on, started_at, title, created_at
           from workout_sessions where local_id = ?`,
        [localId],
      );
      const row = rows[0];
      return row ? toSession(row) : null;
    },
    async setByLocalId(localId) {
      const rows = await sql.all<SetRow>(
        `select local_id, session_local_id, remote_id, exercise_id, exercise_name,
                set_number, set_kind, weight_kg, reps, is_pr, pr_type, created_at
           from workout_sets where local_id = ?`,
        [localId],
      );
      const row = rows[0];
      return row ? toSet(row) : null;
    },
    async listPending(limit) {
      const rows = await sql.all<QueueRow>(
        `select id, kind, entity_local_id, attempts
           from sync_queue
          where state = 'pending'
          order by id asc
          limit ?`,
        [limit],
      );
      return rows.flatMap((row) => {
        if (row.kind !== "insert_session" && row.kind !== "insert_set" && row.kind !== "delete_set") return [];
        return [
          {
            id: Number(row.id),
            kind: row.kind,
            entityLocalId: row.entity_local_id,
            attempts: Number(row.attempts),
          },
        ];
      });
    },
    async queueState(kind, entityLocalId) {
      const rows = await sql.all<{ state: string }>(
        `select state from sync_queue
          where kind = ? and entity_local_id = ?
          order by id desc
          limit 1`,
        [kind, entityLocalId],
      );
      const state = rows[0]?.state;
      if (state === "pending" || state === "error" || state === "done") return state;
      return null;
    },
    pendingCount: async () => count(sql, "select count(*) as count from sync_queue where state = 'pending'"),
    unsyncedSetCount: async () =>
      count(sql, "select count(*) as count from workout_sets where remote_id is null and exercise_id > 0"),
    errorCount: async () => count(sql, "select count(*) as count from sync_queue where state = 'error'"),
    async assignSessionRemoteId(localId, remoteId) {
      await sql.run("update workout_sessions set remote_id = ? where local_id = ?", [remoteId, localId]);
    },
    async assignSetRemoteId(localId, remoteId) {
      await sql.run("update workout_sets set remote_id = ? where local_id = ?", [remoteId, localId]);
    },
    async markQueue(id, state, error) {
      const attempt = state === "done" ? 0 : 1;
      await sql.run(
        `update sync_queue
            set state = ?, last_error = ?, attempts = attempts + ?
          where id = ?`,
        [state, error, attempt, id],
      );
    },
    applyRemoteSession(input) {
      return applyRemoteSession(sql, input);
    },
    applyRemoteSet(input) {
      return applyRemoteSet(sql, input);
    },
  };
}

async function insertSet(sql: SqlExecutor, input: NewSetInput): Promise<StoredSet> {
  const exerciseName = input.exerciseName.trim();
  const weightKg = roundWeight(input.weightKg);
  assertSet(input.exerciseId, exerciseName, weightKg, input.reps, input.performedOn);

  let session = await findSession(sql, input.performedOn);
  if (!session) {
    const localId = createLocalId();
    const startedAt = input.now.toISOString();
    await sql.run(
      `insert into workout_sessions (local_id, remote_id, performed_on, started_at, title, created_at, updated_at)
       values (?, null, ?, ?, null, ?, ?)`,
      [localId, input.performedOn, startedAt, startedAt, startedAt],
    );
    await enqueue(sql, "insert_session", localId, startedAt);
    session = {
      localId,
      remoteId: null,
      performedOn: input.performedOn,
      startedAt,
      title: null,
    };
  }

  const setNumber = await nextSetNumber(sql, session.localId, input.exerciseId);
  if (setNumber > 100) throw new Error("A workout can hold 100 sets of one exercise.");

  const historyRows = await sql.all<{ weight_kg: number; reps: number }>(
    `select weight_kg, reps from workout_sets where exercise_id = ? order by created_at asc`,
    [input.exerciseId],
  );
  const pr = detectPersonalRecords(
    { weightKg, reps: input.reps },
    historyRows.map((row) => ({ weightKg: Number(row.weight_kg), reps: Number(row.reps) })),
  );

  const localId = createLocalId();
  const createdAt = input.now.toISOString();
  await sql.run(
    `insert into workout_sets (
       local_id, session_local_id, remote_id, exercise_id, exercise_name,
       set_number, set_kind, weight_kg, reps, is_pr, pr_type, created_at, updated_at
     ) values (?, ?, null, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      localId,
      session.localId,
      input.exerciseId,
      exerciseName,
      setNumber,
      input.setKind === "dropset" ? "dropset" : "working",
      weightKg,
      input.reps,
      pr.isPr ? 1 : 0,
      pr.prType,
      createdAt,
      createdAt,
    ],
  );
  if (input.exerciseId > 0) await enqueue(sql, "insert_set", localId, createdAt);

  return {
    localId,
    sessionLocalId: session.localId,
    remoteId: null,
    exerciseId: input.exerciseId,
    exerciseName,
    setNumber,
    weightKg,
    reps: input.reps,
    setKind: input.setKind === "dropset" ? "dropset" : "working",
    isPr: pr.isPr,
    prType: pr.prType,
    createdAt,
  };
}

async function applyRemoteSession(sql: SqlExecutor, input: RemoteSession): Promise<"applied" | "ignored"> {
  const rows = await sql.all<{ local_id: string; updated_at: string | null }>(
    "select local_id, updated_at from workout_sessions where remote_id = ?",
    [input.remoteId],
  );
  const existing = rows[0];
  if (existing && !remoteIsNewer(input.updatedAt, existing.updated_at)) return "ignored";
  if (existing) {
    await sql.run(
      `update workout_sessions
          set performed_on = ?, started_at = ?, title = ?, updated_at = ?
        where local_id = ?`,
      [input.performedOn, input.startedAt, input.title, input.updatedAt, existing.local_id],
    );
    return "applied";
  }
  await sql.run(
    `insert into workout_sessions (local_id, remote_id, performed_on, started_at, title, created_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?)`,
    [createLocalId(), input.remoteId, input.performedOn, input.startedAt, input.title, input.startedAt, input.updatedAt],
  );
  return "applied";
}

async function applyRemoteSet(sql: SqlExecutor, input: RemoteSet): Promise<"applied" | "ignored"> {
  const rows = await sql.all<{ local_id: string; updated_at: string | null }>(
    "select local_id, updated_at from workout_sets where remote_id = ?",
    [input.remoteId],
  );
  const existing = rows[0];
  if (existing && !remoteIsNewer(input.updatedAt, existing.updated_at)) return "ignored";
  if (existing) {
    await sql.run(
      `update workout_sets
          set set_number = ?, set_kind = ?, weight_kg = ?, reps = ?, updated_at = ?
        where local_id = ?`,
      [input.setNumber, input.setKind, input.weightKg, input.reps, input.updatedAt, existing.local_id],
    );
    return "applied";
  }
  const sessions = await sql.all<{ local_id: string }>(
    "select local_id from workout_sessions where remote_id = ?",
    [input.workoutLogId],
  );
  const sessionLocalId = sessions[0]?.local_id;
  if (!sessionLocalId) return "ignored";
  await sql.run(
    `insert into workout_sets (
       local_id, session_local_id, remote_id, exercise_id, exercise_name,
       set_number, set_kind, weight_kg, reps, is_pr, pr_type, created_at, updated_at
     ) values (?, ?, ?, ?, 'Exercise', ?, ?, ?, ?, 0, null, ?, ?)`,
    [
      createLocalId(),
      sessionLocalId,
      input.remoteId,
      input.exerciseId,
      input.setNumber,
      input.setKind,
      input.weightKg,
      input.reps,
      input.updatedAt,
      input.updatedAt,
    ],
  );
  return "applied";
}

async function deleteSet(sql: SqlExecutor, localId: string): Promise<void> {
  const rows = await sql.all<SetRow>(
    `select local_id, session_local_id, remote_id, exercise_id, exercise_name,
            set_number, set_kind, weight_kg, reps, is_pr, pr_type, created_at
       from workout_sets where local_id = ?`,
    [localId],
  );
  const row = rows[0];
  if (!row) return;
  await sql.run(
    `update sync_queue
        set state = 'done', last_error = null
      where kind = 'insert_set' and entity_local_id = ? and state in ('pending', 'error')`,
    [localId],
  );
  await sql.run("delete from workout_sets where local_id = ?", [localId]);
  if (row.remote_id != null) {
    await enqueue(sql, "delete_set", String(Number(row.remote_id)), new Date().toISOString());
  }
}

async function findSession(sql: SqlExecutor, performedOn: string): Promise<StoredSession | null> {
  const rows = await sql.all<SessionRow>(
    `select local_id, remote_id, performed_on, started_at, title, created_at
       from workout_sessions
      where performed_on = ?
      order by created_at desc
      limit 1`,
    [performedOn],
  );
  const row = rows[0];
  return row ? toSession(row) : null;
}

async function nextSetNumber(sql: SqlExecutor, sessionLocalId: string, exerciseId: number): Promise<number> {
  const rows = await sql.all<{ next_number: number | bigint }>(
    `select coalesce(max(set_number), 0) + 1 as next_number
       from workout_sets
      where session_local_id = ? and exercise_id = ?`,
    [sessionLocalId, exerciseId],
  );
  return Number(rows[0]?.next_number ?? 1);
}

async function enqueue(
  sql: SqlExecutor,
  kind: QueuedMutation["kind"],
  entityLocalId: string,
  createdAt: string,
): Promise<void> {
  await sql.run(
    `insert into sync_queue (kind, entity_local_id, state, attempts, last_error, created_at)
     values (?, ?, 'pending', 0, null, ?)`,
    [kind, entityLocalId, createdAt],
  );
}

async function count(sql: SqlExecutor, statement: string): Promise<number> {
  const rows = await sql.all<{ count: number | bigint }>(statement);
  return Number(rows[0]?.count ?? 0);
}

function assertSet(
  exerciseId: number,
  exerciseName: string,
  weightKg: number,
  reps: number,
  performedOn: string,
): void {
  if (!Number.isInteger(exerciseId) || exerciseId === 0) {
    throw new Error("Choose an exercise from the catalog.");
  }
  if (!exerciseName) throw new Error("Exercise name is missing.");
  if (!Number.isFinite(weightKg) || weightKg < 0 || weightKg > 9999) {
    throw new Error("Weight must be between 0 and 9999 kg.");
  }
  if (!Number.isInteger(reps) || reps < 1 || reps > 1000) {
    throw new Error("Reps must be between 1 and 1000.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(performedOn)) {
    throw new Error("Workout date is invalid.");
  }
}

function roundWeight(weightKg: number): number {
  return Math.round(weightKg * 100) / 100;
}

function toSession(row: SessionRow): StoredSession {
  return {
    localId: row.local_id,
    remoteId: row.remote_id == null ? null : Number(row.remote_id),
    performedOn: row.performed_on,
    startedAt: row.started_at,
    title: row.title,
  };
}

function toSet(row: SetRow): StoredSet {
  const prType = parsePrType(row.pr_type);
  return {
    localId: row.local_id,
    sessionLocalId: row.session_local_id,
    remoteId: row.remote_id == null ? null : Number(row.remote_id),
    exerciseId: Number(row.exercise_id),
    exerciseName: row.exercise_name,
    setNumber: Number(row.set_number),
    weightKg: Number(row.weight_kg),
    reps: Number(row.reps),
    setKind: row.set_kind === "dropset" ? "dropset" : "working",
    isPr: Number(row.is_pr) === 1 || prType != null,
    prType,
    createdAt: row.created_at,
  };
}

function parsePrType(value: string | null): PrType | null {
  if (value === "weight" || value === "reps" || value === "volume" || value === "e1rm") return value;
  return null;
}

function createLocalId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
