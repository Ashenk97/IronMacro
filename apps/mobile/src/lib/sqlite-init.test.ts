import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { openCatalogStore } from "./catalog-cache/store.ts";
import type { SqlExecutor, SqlValue } from "./workout-sync/store.ts";
import {
  CATALOG_NAME_ITEM_TYPE_INDEX,
  SQLITE_JOURNAL_MODE,
  SQLITE_SYNCHRONOUS,
  tuneSqliteConnection,
} from "./sqlite-init.ts";

test("startup sets WAL and NORMAL synchronous without a sync SQLite API", async () => {
  assert.match(SQLITE_JOURNAL_MODE, /journal_mode\s*=\s*WAL/i);
  assert.match(SQLITE_SYNCHRONOUS, /synchronous\s*=\s*NORMAL/i);
  assert.match(CATALOG_NAME_ITEM_TYPE_INDEX, /name collate nocase/i);
  assert.match(CATALOG_NAME_ITEM_TYPE_INDEX, /item_type/);
  const opener = readFileSync(new URL("./catalog-cache/sqlite.ts", import.meta.url), "utf8");
  assert.match(opener, /openDatabaseAsync/);
  assert.match(opener, /getAllAsync/);
  assert.doesNotMatch(opener, /openDatabaseSync|getAllSync|execSync/);

  const dir = mkdtempSync(join(tmpdir(), "ironmacro-sqlite-"));
  const db = new DatabaseSync(join(dir, "catalog.db"));
  try {
    await tuneSqliteConnection({
      execAsync(source) {
        db.exec(source);
        return Promise.resolve();
      },
    });
    const journal = db.prepare("pragma journal_mode").get() as { journal_mode: string };
    const sync = db.prepare("pragma synchronous").get() as { synchronous: number };
    assert.equal(journal.journal_mode, "wal");
    assert.equal(sync.synchronous, 1);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ingredient search over thousands of rows stays under 15ms on the covering index", async () => {
  const db = new DatabaseSync(":memory:");
  const store = await openCatalogStore(nodeSql(db));
  const rows = Array.from({ length: 4000 }, (_, index) => ({
    id: index + 1,
    name: `Ingredient ${index}`,
    servingSize: 100,
    servingUnit: "g",
    calories: 100,
    protein: 10,
    carbs: 10,
    fat: 1,
  }));
  rows[2500] = {
    id: 2501,
    name: "Rolled oats",
    servingSize: 100,
    servingUnit: "g",
    calories: 389,
    protein: 13,
    carbs: 66,
    fat: 7,
  };
  await store.replaceIngredients(rows);

  const defined = db
    .prepare("select sql from sqlite_master where type = 'index' and name = ?")
    .get("catalog_entries_name_item_type_idx") as { sql: string };
  assert.match(defined.sql, /name collate nocase/i);
  assert.match(defined.sql, /item_type/i);

  await store.search("oats", "ingredient");
  const started = performance.now();
  const hits = await store.search("oats", "ingredient");
  const elapsed = performance.now() - started;

  assert.deepEqual(hits.map((hit) => hit.name), ["Rolled oats"]);
  assert.ok(elapsed < 15, `ingredient search took ${elapsed.toFixed(2)}ms`);
  db.close();
});

function nodeSql(db: DatabaseSync): SqlExecutor {
  return {
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params = []) {
      const result = db.prepare(sql).run(...(params as SqlValue[]));
      return { lastInsertRowId: Number(result.lastInsertRowid) };
    },
    async all<T>(sql: string, params: readonly SqlValue[] = []) {
      return db.prepare(sql).all(...params) as T[];
    },
    async transaction<T>(work: () => Promise<T>) {
      db.exec("begin");
      try {
        const value = await work();
        db.exec("commit");
        return value;
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    },
  };
}
