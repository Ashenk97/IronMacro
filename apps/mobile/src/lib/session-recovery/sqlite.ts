import * as SQLite from "expo-sqlite";

import { openOutboxStore, type OutboxStore, type SqlExecutor, type SqlValue } from "./store.ts";

let opening: Promise<OutboxStore> | null = null;

export function openSqliteOutbox(): Promise<OutboxStore> {
  opening ??= openDatabase().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

async function openDatabase(): Promise<OutboxStore> {
  const database = await SQLite.openDatabaseAsync("ironmacro-session.db");
  try {
    await database.execAsync("pragma journal_mode = wal;");
  } catch {
    // Web SQLite does not accept WAL. The default journal still persists the queue.
  }
  return openOutboxStore(createExecutor(database));
}

function createExecutor(database: SQLite.SQLiteDatabase): SqlExecutor {
  let chain: Promise<void> = Promise.resolve();
  const enqueue = <T>(work: () => Promise<T>): Promise<T> => {
    const run = chain.then(work, work);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
  const paramsOf = (params?: readonly SqlValue[]): SqlValue[] => (params ? [...params] : []);
  return {
    exec(sql) {
      return enqueue(() => database.execAsync(sql));
    },
    async run(sql, params) {
      const result = await enqueue(() => database.runAsync(sql, paramsOf(params)));
      return { lastInsertRowId: result.lastInsertRowId };
    },
    all(sql, params) {
      return enqueue(() => database.getAllAsync(sql, paramsOf(params)));
    },
  };
}
