import * as SQLite from "expo-sqlite";

import { openWorkoutStore, type SqlExecutor, type SqlValue, type WorkoutStore } from "./store.ts";

let opening: Promise<WorkoutStore> | null = null;

export function openSqliteWorkoutStore(): Promise<WorkoutStore> {
  opening ??= openDatabase();
  return opening;
}

async function openDatabase(): Promise<WorkoutStore> {
  const database = await SQLite.openDatabaseAsync("ironmacro-workouts.db");
  try {
    await database.execAsync("pragma journal_mode = wal;");
  } catch {
    // Web SQLite does not accept WAL. The default journal still persists the log.
  }
  return openWorkoutStore(createExecutor(database));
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
