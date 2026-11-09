import type { SupabaseClient } from "@supabase/supabase-js";

export const CATALOG_CHUNK_SIZE = 1000;

export interface SluggedRow {
  slug: string;
}

export async function batchInsert<Row extends SluggedRow>(
  rows: readonly Row[],
  write: (batch: readonly Row[]) => Promise<void>,
  batchSize = 500,
): Promise<number> {
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new Error("batchSize must be a positive integer");
  }

  let written = 0;
  for (let index = 0; index < rows.length; index += batchSize) {
    const batch = dedupeBySlug(rows.slice(index, index + batchSize));
    if (batch.length === 0) continue;
    await write(batch);
    written += batch.length;
  }
  return written;
}

export class BatchWriter<Row extends SluggedRow> {
  private pending: Row[] = [];
  private readonly write: (batch: readonly Row[]) => Promise<void>;
  private readonly batchSize: number;
  written = 0;

  constructor(
    write: (batch: readonly Row[]) => Promise<void>,
    batchSize = 500,
  ) {
    if (!Number.isInteger(batchSize) || batchSize < 1) {
      throw new Error("batchSize must be a positive integer");
    }
    this.write = write;
    this.batchSize = batchSize;
  }

  async push(row: Row): Promise<void> {
    this.pending.push(row);
    if (this.pending.length >= this.batchSize) await this.flush();
  }

  async flush(): Promise<void> {
    if (this.pending.length === 0) return;
    const batch = dedupeBySlug(this.pending);
    this.pending = [];
    if (batch.length === 0) return;
    await this.write(batch);
    this.written += batch.length;
  }
}

export function dedupeBySlug<Row extends SluggedRow>(rows: readonly Row[]): Row[] {
  const bySlug = new Map<string, Row>();
  for (const row of rows) bySlug.set(row.slug, row);
  return [...bySlug.values()];
}

const WRITE_RETRY_DELAYS_MS = [500, 1000, 2000, 4000];

export async function upsertMasterRows<Row extends SluggedRow>(
  supabase: SupabaseClient,
  table: "master_exercises" | "master_foods",
  rows: readonly Row[],
): Promise<void> {
  let lastMessage = "unknown error";
  for (let attempt = 0; attempt <= WRITE_RETRY_DELAYS_MS.length; attempt += 1) {
    const { error } = await supabase.from(table).upsert([...rows], { onConflict: "slug" });
    if (!error) return;
    lastMessage = error.message;
    if (attempt === WRITE_RETRY_DELAYS_MS.length || !isRetryableWriteError(error.message)) break;
    await new Promise((resolve) => setTimeout(resolve, WRITE_RETRY_DELAYS_MS[attempt]));
  }
  throw new Error(`${table} batch failed: ${lastMessage}`);
}

function isRetryableWriteError(message: string): boolean {
  return /429|rate limit|too many requests|timeout|timed out|fetch failed|econnreset|eai_again|502|503|504|bad gateway|unavailable/i.test(
    message,
  );
}
