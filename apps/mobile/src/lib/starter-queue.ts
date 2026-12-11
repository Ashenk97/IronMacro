import * as SQLite from "expo-sqlite";

import { tuneSqliteConnection } from "@/lib/sqlite-init";
import {
  mergeStarterSelection,
  type HydratedSplit,
  type StagedBatch,
  type StarterSelection,
} from "@ironmacro/db";

const SCHEMA = `create table if not exists starter_import (
  id integer primary key check (id = 1),
  split integer not null,
  recipe integer not null,
  pending integer not null,
  snapshot text not null,
  purge integer not null default 0
)`;

export interface StarterQueueRecord {
  selection: StarterSelection;
  pending: boolean;
  purge: boolean;
  split: HydratedSplit | null;
  batch: StagedBatch | null;
}

let opening: Promise<SQLite.SQLiteDatabase> | null = null;

function database(): Promise<SQLite.SQLiteDatabase> {
  opening ??= SQLite.openDatabaseAsync("ironmacro-starter.db")
    .then(async (db) => {
      await tuneSqliteConnection(db);
      await db.execAsync(SCHEMA);
      const columns = await db.getAllAsync<{ name: string }>("pragma table_info(starter_import)");
      if (!columns.some((column) => column.name === "purge")) {
        await db.execAsync("alter table starter_import add column purge integer not null default 0");
      }
      return db;
    })
    .catch((error: unknown) => {
      opening = null;
      throw error;
    });
  return opening;
}

export async function readStarterQueue(): Promise<StarterQueueRecord | null> {
  const db = await database();
  const rows = await db.getAllAsync<{
    split: number;
    recipe: number;
    pending: number;
    purge: number;
    snapshot: string;
  }>("select split, recipe, pending, purge, snapshot from starter_import where id = 1");
  const row = rows[0];
  if (!row) return null;
  const snapshot = parseSnapshot(row.snapshot);
  return {
    selection: { split: row.split === 1, recipe: row.recipe === 1 },
    pending: row.pending === 1,
    purge: row.purge === 1,
    split: snapshot.split,
    batch: snapshot.batch,
  };
}

export async function writeStarterQueue(
  current: StarterQueueRecord | null,
  selection: StarterSelection,
  snapshot: { split: HydratedSplit | null; batch: StagedBatch | null },
): Promise<StarterQueueRecord> {
  const merged = mergeStarterSelection(current?.pending ? current.selection : null, selection);
  const record: StarterQueueRecord = {
    selection: merged,
    pending: true,
    purge: false,
    split: snapshot.split,
    batch: snapshot.batch,
  };
  const db = await database();
  await db.runAsync(
    `insert into starter_import (id, split, recipe, pending, snapshot, purge)
     values (1, ?, ?, 1, ?, 0)
     on conflict(id) do update set
       split = excluded.split,
       recipe = excluded.recipe,
       pending = 1,
       snapshot = excluded.snapshot,
       purge = 0`,
    merged.split ? 1 : 0,
    merged.recipe ? 1 : 0,
    JSON.stringify({ split: record.split, batch: record.batch }),
  );
  return record;
}

export async function writeStarterPurge(): Promise<void> {
  const db = await database();
  await db.runAsync(
    `insert into starter_import (id, split, recipe, pending, snapshot, purge)
     values (1, 0, 0, 1, ?, 1)
     on conflict(id) do update set
       split = 0,
       recipe = 0,
       pending = 1,
       snapshot = excluded.snapshot,
       purge = 1`,
    JSON.stringify({ split: null, batch: null }),
  );
}

export async function markStarterQueueSynced(): Promise<void> {
  const db = await database();
  await db.runAsync("update starter_import set pending = 0 where id = 1");
}

function parseSnapshot(value: string): { split: HydratedSplit | null; batch: StagedBatch | null } {
  try {
    const parsed = JSON.parse(value) as { split?: HydratedSplit | null; batch?: StagedBatch | null };
    return {
      split: parsed.split ?? null,
      batch: parsed.batch ?? null,
    };
  } catch {
    return { split: null, batch: null };
  }
}
