import {
  EMPTY_CATALOG_FILTERS,
  equipmentIndex,
  equipmentLikeNeedles,
  muscleIndex,
  muscleLikeNeedles,
  type CatalogFilterSelection,
} from "@ironmacro/db";

import type { SqlExecutor, SqlValue } from "@/lib/workout-sync/store.ts";

import { CATALOG_NAME_ITEM_TYPE_INDEX } from "../sqlite-init.ts";
import { formatCatalogNumber, likePattern, searchHaystack, searchTerms } from "./text.ts";
import { barcodeKeys, normalizeBarcode } from "./barcode.ts";
import {
  CATALOG_CACHE_LIMIT,
  type BarcodedFood,
  type CatalogCounts,
  type CatalogExerciseInput,
  type CatalogHit,
  type CatalogIngredientInput,
  type CatalogKind,
  type CatalogScope,
} from "./types.ts";

const SCHEMA = `
create table if not exists catalog_entries (
  kind text not null,
  remote_id integer not null,
  name text not null,
  detail text not null,
  search_text text not null,
  equipment text not null default '',
  muscles text not null default '',
  item_type text not null default '',
  image_url text not null default '',
  primary key (kind, remote_id)
);

create index if not exists catalog_entries_kind_name_idx
  on catalog_entries (kind, name);

${CATALOG_NAME_ITEM_TYPE_INDEX};

create table if not exists master_food_barcodes (
  barcode text primary key,
  remote_id integer not null,
  name text not null,
  brand text not null default '',
  serving_size real not null,
  serving_unit text not null,
  calories real not null,
  protein real not null,
  carbs real not null,
  fat real not null
);

create index if not exists master_food_barcodes_remote_idx
  on master_food_barcodes (remote_id);
`;

interface CatalogRow {
  kind: CatalogKind;
  id: number;
  name: string;
  detail: string;
  imageUrl: string | null;
}

interface StoredRow {
  id: number;
  name: string;
  detail: string;
  searchText: string;
  equipment: string;
  muscles: string;
  itemType: string;
  imageUrl: string;
}

export interface CatalogStore {
  replaceExercises(rows: readonly CatalogExerciseInput[], limit?: number): Promise<number>;
  replaceIngredients(rows: readonly CatalogIngredientInput[], limit?: number): Promise<number>;
  search(query: string, scope: CatalogScope, filters?: CatalogFilterSelection): Promise<CatalogHit[]>;
  counts(): Promise<CatalogCounts>;
  exerciseMuscles(ids: readonly number[]): Promise<Map<number, string[]>>;
  replaceBarcodes(rows: readonly BarcodedFood[], limit?: number): Promise<number>;
  upsertBarcode(row: BarcodedFood): Promise<void>;
  findByBarcode(code: string): Promise<BarcodedFood | null>;
}

export async function openCatalogStore(db: SqlExecutor): Promise<CatalogStore> {
  await db.exec(SCHEMA);
  await ensureFilterColumns(db);

  return {
    replaceExercises(rows, limit = CATALOG_CACHE_LIMIT) {
      return replaceKind(
        db,
        "exercise",
        rows.slice(0, limit).map((row) => ({
          id: row.id,
          name: row.name,
          detail: exerciseDetail(row),
          searchText: searchHaystack([row.name, row.equipment, ...row.primaryMuscles]),
          equipment: equipmentIndex(row.equipment),
          muscles: muscleIndex(row.primaryMuscles),
          itemType: "",
          imageUrl: row.gifUrl ?? "",
        })),
      );
    },
    replaceIngredients(rows, limit = CATALOG_CACHE_LIMIT) {
      return replaceKind(
        db,
        "ingredient",
        rows.slice(0, limit).map((row) => ({
          id: row.id,
          name: row.name,
          detail: ingredientDetail(row),
          searchText: searchHaystack([row.name, row.servingUnit]),
          equipment: "",
          muscles: "",
          itemType: "raw",
          imageUrl: "",
        })),
      );
    },
    search(query, scope, filters = EMPTY_CATALOG_FILTERS) {
      return searchEntries(db, query, scope, filters);
    },
    counts() {
      return countEntries(db);
    },
    exerciseMuscles(ids) {
      return musclesForExercises(db, ids);
    },
    async replaceBarcodes(rows, limit = CATALOG_CACHE_LIMIT) {
      const accepted = rows.slice(0, limit);
      let written = 0;
      await db.transaction(async () => {
        await db.run("delete from master_food_barcodes");
        for (const row of accepted) {
          if (await writeBarcode(db, row)) written += 1;
        }
      });
      return written;
    },
    async upsertBarcode(row) {
      await writeBarcode(db, row);
    },
    findByBarcode(code) {
      return findBarcode(db, code);
    },
  };
}

async function ensureFilterColumns(db: SqlExecutor): Promise<void> {
  const columns = await db.all<{ name: string }>("pragma table_info(catalog_entries)");
  const names = new Set(columns.map((column) => column.name));
  const additions = [
    ["equipment", "equipment text not null default ''"],
    ["muscles", "muscles text not null default ''"],
    ["item_type", "item_type text not null default ''"],
    ["image_url", "image_url text not null default ''"],
  ] as const;
  for (const [name, definition] of additions) {
    if (!names.has(name)) await db.exec(`alter table catalog_entries add column ${definition}`);
  }
}

async function replaceKind(db: SqlExecutor, kind: CatalogKind, rows: readonly StoredRow[]): Promise<number> {
  await db.transaction(async () => {
    await db.run("delete from catalog_entries where kind = ?", [kind]);
    for (const row of rows) {
      await db.run(
        `insert into catalog_entries
           (kind, remote_id, name, detail, search_text, equipment, muscles, item_type, image_url)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [kind, row.id, row.name, row.detail, row.searchText, row.equipment, row.muscles, row.itemType, row.imageUrl],
      );
    }
  });
  return rows.length;
}

async function searchEntries(
  db: SqlExecutor,
  query: string,
  scope: CatalogScope,
  selection: CatalogFilterSelection,
): Promise<CatalogHit[]> {
  const filters = ["(? = 'all' or kind = ?)"];
  const params: SqlValue[] = [scope, scope === "all" ? "" : scope];
  for (const term of searchTerms(query)) {
    filters.push("search_text like ? escape '\\'");
    params.push(likePattern(term));
  }
  const exerciseMatch = [
    likeGroup("muscles", muscleLikeNeedles(selection.muscles), params),
    likeGroup("equipment", equipmentLikeNeedles(selection.equipment), params),
  ].filter((clause): clause is string => Boolean(clause));
  if (exerciseMatch.length > 0) {
    filters.push(`(kind <> 'exercise' or (${exerciseMatch.join(" and ")}))`);
  }
  if (selection.foodTypes.length > 0) {
    filters.push(
      `(kind = 'exercise' or coalesce(nullif(item_type, ''), 'raw') in (${selection.foodTypes.map(() => "?").join(", ")}))`,
    );
    params.push(...selection.foodTypes);
  }
  params.push(CATALOG_CACHE_LIMIT);

  const rows = await db.all<CatalogRow>(
    `select kind, remote_id as id, name, detail, image_url as imageUrl
     from catalog_entries
     where ${filters.join(" and ")}
     order by name collate nocase, kind, remote_id
     limit ?`,
    params,
  );
  return rows.map((row) => ({
    ...row,
    imageUrl: row.imageUrl && row.imageUrl.length > 0 ? row.imageUrl : null,
  }));
}

async function countEntries(db: SqlExecutor): Promise<CatalogCounts> {
  const rows = await db.all<{ kind: CatalogKind; total: number }>(
    `select kind, count(*) as total
     from catalog_entries
     group by kind`,
  );
  const counts = { exercises: 0, ingredients: 0 };
  for (const row of rows) {
    if (row.kind === "exercise") counts.exercises = Number(row.total);
    if (row.kind === "ingredient") counts.ingredients = Number(row.total);
  }
  return counts;
}

async function musclesForExercises(db: SqlExecutor, ids: readonly number[]): Promise<Map<number, string[]>> {
  const muscles = new Map<number, string[]>();
  const unique = [...new Set(ids)];
  for (let index = 0; index < unique.length; index += 100) {
    const chunk = unique.slice(index, index + 100);
    const rows = await db.all<{ remote_id: number; muscles: string }>(
      `select remote_id, muscles
         from catalog_entries
        where kind = 'exercise' and remote_id in (${chunk.map(() => "?").join(", ")})`,
      chunk,
    );
    for (const row of rows) {
      muscles.set(
        Number(row.remote_id),
        row.muscles
          .split("|")
          .map((name) => name.trim())
          .filter((name) => name.length > 0),
      );
    }
  }
  return muscles;
}

function likeGroup(column: string, needles: readonly string[], params: SqlValue[]): string | null {
  if (needles.length === 0) return null;
  const clauses = needles.map((needle) => {
    params.push(likePattern(needle));
    return `${column} like ? escape '\\'`;
  });
  return `(${clauses.join(" or ")})`;
}

function exerciseDetail(row: CatalogExerciseInput): string {
  return [row.equipment, ...row.primaryMuscles].filter((part) => part && part.trim()).join(" · ");
}

function ingredientDetail(row: CatalogIngredientInput): string {
  return `${formatCatalogNumber(row.servingSize)} ${row.servingUnit} · ${formatCatalogNumber(row.calories)} kcal · ${formatCatalogNumber(row.protein)} g protein`;
}

interface BarcodeRow {
  id: number;
  barcode: string;
  name: string;
  brand: string;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const BARCODE_UPSERT = `
insert into master_food_barcodes
  (barcode, remote_id, name, brand, serving_size, serving_unit, calories, protein, carbs, fat)
values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
on conflict(barcode) do update set
  remote_id = excluded.remote_id,
  name = excluded.name,
  brand = excluded.brand,
  serving_size = excluded.serving_size,
  serving_unit = excluded.serving_unit,
  calories = excluded.calories,
  protein = excluded.protein,
  carbs = excluded.carbs,
  fat = excluded.fat
`;

async function writeBarcode(db: SqlExecutor, row: BarcodedFood): Promise<boolean> {
  const barcode = normalizeBarcode(row.barcode);
  if (!barcode) return false;
  await db.run(BARCODE_UPSERT, [
    barcode,
    row.id,
    row.name,
    row.brand ?? "",
    row.servingSize,
    row.servingUnit,
    row.calories,
    row.protein,
    row.carbs,
    row.fat,
  ]);
  return true;
}

async function findBarcode(db: SqlExecutor, raw: string): Promise<BarcodedFood | null> {
  const keys = barcodeKeys(raw);
  if (keys.length === 0) return null;
  const rows = await db.all<BarcodeRow>(
    `select remote_id as id, barcode, name, brand,
            serving_size as servingSize, serving_unit as servingUnit,
            calories, protein, carbs, fat
       from master_food_barcodes
      where barcode in (${keys.map(() => "?").join(", ")})`,
    keys,
  );
  const match = rows.find((row) => row.barcode === keys[0]) ?? rows[0];
  if (!match) return null;
  return {
    id: Number(match.id),
    barcode: match.barcode,
    name: match.name,
    brand: match.brand.length > 0 ? match.brand : null,
    servingSize: Number(match.servingSize),
    servingUnit: match.servingUnit,
    calories: Number(match.calories),
    protein: Number(match.protein),
    carbs: Number(match.carbs),
    fat: Number(match.fat),
  };
}
