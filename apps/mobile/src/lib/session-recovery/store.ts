export type SqlValue = string | number | null;

export interface SqlExecutor {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<{ lastInsertRowId: number }>;
  all<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
}

export interface OutboxWrite {
  id: number;
  method: string;
  url: string;
  body: string | null;
}

export interface OutboxStore {
  enqueue(input: { method: string; url: string; body: string | null; now: string }): Promise<number>;
  listPending(limit: number): Promise<OutboxWrite[]>;
  markDone(id: number): Promise<void>;
  markRetry(id: number, message: string): Promise<void>;
  markError(id: number, message: string): Promise<void>;
  pendingCount(): Promise<number>;
  writeCache(key: string, value: string): Promise<void>;
  readCache(key: string): Promise<string | null>;
}

const SCHEMA = `
create table if not exists session_outbox (
  id integer primary key autoincrement,
  method text not null,
  url text not null,
  body text not null default '',
  state text not null,
  attempts integer not null default 0,
  last_error text,
  created_at text not null
);

create unique index if not exists session_outbox_pending_idx
  on session_outbox (method, url, body) where state = 'pending';

create table if not exists session_cache (
  key text primary key,
  value text not null
);
`;

interface OutboxRow {
  id: number;
  method: string;
  url: string;
  body: string;
}

export async function openOutboxStore(sql: SqlExecutor): Promise<OutboxStore> {
  await sql.exec(SCHEMA);
  return {
    async enqueue(input) {
      const body = input.body ?? "";
      const inserted = await sql.run(
        `insert into session_outbox (method, url, body, state, attempts, created_at)
         values (?, ?, ?, 'pending', 0, ?)
         on conflict (method, url, body) where state = 'pending' do nothing`,
        [input.method.toUpperCase(), input.url, body, input.now],
      );
      if (inserted.lastInsertRowId > 0) return inserted.lastInsertRowId;
      const rows = await sql.all<{ id: number }>(
        `select id from session_outbox
         where method = ? and url = ? and body = ? and state = 'pending'
         limit 1`,
        [input.method.toUpperCase(), input.url, body],
      );
      return rows[0]?.id ?? 0;
    },
    async listPending(limit) {
      const rows = await sql.all<OutboxRow>(
        `select id, method, url, body from session_outbox
         where state = 'pending'
         order by id
         limit ?`,
        [limit],
      );
      return rows.map((row) => ({
        id: row.id,
        method: row.method,
        url: row.url,
        body: row.body.length > 0 ? row.body : null,
      }));
    },
    markDone(id) {
      return sql.run(`update session_outbox set state = 'done', last_error = null where id = ?`, [id]).then(() => undefined);
    },
    markRetry(id, message) {
      return sql
        .run(
          `update session_outbox
           set state = 'pending', attempts = attempts + 1, last_error = ?
           where id = ?`,
          [message, id],
        )
        .then(() => undefined);
    },
    markError(id, message) {
      return sql
        .run(
          `update session_outbox
           set state = 'error', attempts = attempts + 1, last_error = ?
           where id = ?`,
          [message, id],
        )
        .then(() => undefined);
    },
    async pendingCount() {
      const rows = await sql.all<{ count: number }>(
        `select count(*) as count from session_outbox where state = 'pending'`,
      );
      return rows[0]?.count ?? 0;
    },
    async writeCache(key, value) {
      await sql.run(
        `insert into session_cache (key, value) values (?, ?)
         on conflict (key) do update set value = excluded.value`,
        [key, value],
      );
    },
    async readCache(key) {
      const rows = await sql.all<{ value: string }>(`select value from session_cache where key = ? limit 1`, [key]);
      return rows[0]?.value ?? null;
    },
  };
}
