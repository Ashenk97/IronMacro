/** Startup pragmas for the on-device databases. Both run through expo-sqlite's async API. */
export const SQLITE_JOURNAL_MODE = "PRAGMA journal_mode = WAL;";
export const SQLITE_SYNCHRONOUS = "PRAGMA synchronous = NORMAL;";

/**
 * Covering index for offline ingredient search.
 * Leading columns are name and item_type. The remaining columns are the
 * search projection, so a hit does not read the table row.
 */
export const CATALOG_NAME_ITEM_TYPE_INDEX = `create index if not exists catalog_entries_name_item_type_idx
  on catalog_entries (
    name collate nocase,
    item_type,
    kind,
    remote_id,
    detail,
    image_url,
    search_text
  )`;

export async function tuneSqliteConnection(database: {
  execAsync(source: string): Promise<unknown>;
}): Promise<void> {
  try {
    await database.execAsync(SQLITE_JOURNAL_MODE);
  } catch {
    // Web SQLite does not accept WAL. The default journal still persists.
  }
  try {
    await database.execAsync(SQLITE_SYNCHRONOUS);
  } catch {
    // Some web builds reject durability pragmas. Queries still stay asynchronous.
  }
}
