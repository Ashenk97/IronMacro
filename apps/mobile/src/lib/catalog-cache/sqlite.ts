import * as SQLite from "expo-sqlite";

import type { SqlExecutor, SqlValue } from "@/lib/workout-sync/store.ts";

import { openCatalogStore, type CatalogStore } from "./store.ts";

let opening: Promise<CatalogStore> | null = null;

export function openSqliteCatalogStore(): Promise<CatalogStore> {
  opening ??= openDatabase();
  return opening;
}

async function openDatabase(): Promise<CatalogStore> {
  const database = await SQLite.openDatabaseAsync("ironmacro-catalog.db");
  try {
    await database.execAsync("pragma journal_mode = wal;");
  } catch {
    // Web SQLite does not accept WAL. The default journal still persists the catalog.
  }
  return openCatalogStore(createExecutor(database));
}

function createExecutor(database: SQLite.SQLiteDatabase): SqlExecutor {
  let chain: Promise<void> = Promise.resolve();
  let inTransaction = false;

  const enqueue = <T>(work: () => Promise<T>): Promise<T> => {
    if (inTransaction) return work();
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
    async transaction(work) {
      let result!: Awaited<ReturnType<typeof work>>;
      await enqueue(() =>
        database.withTransactionAsync(async () => {
          inTransaction = true;
          try {
            result = await work();
          } finally {
            inTransaction = false;
          }
        }),
      );
      return result;
    },
  };
}
