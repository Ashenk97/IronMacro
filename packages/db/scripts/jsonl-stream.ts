import fs from "node:fs";
import type { Readable } from "node:stream";
import { createGunzip } from "node:zlib";

export const JSONL_HIGH_WATER_MARK = 1024 * 1024;

export type JsonlItem =
  | { ok: true; value: unknown }
  | { ok: false };

export function openDumpStream(
  filePath: string,
  highWaterMark = JSONL_HIGH_WATER_MARK,
): Readable {
  const dump = fs.createReadStream(filePath, { highWaterMark });
  if (!filePath.toLowerCase().endsWith(".gz")) return dump;

  const gunzip = createGunzip();
  dump.on("error", (error) => {
    gunzip.destroy(error);
  });
  gunzip.on("close", () => {
    if (!dump.destroyed) dump.destroy();
  });
  return dump.pipe(gunzip);
}

export async function* parseJsonl(
  source: AsyncIterable<Buffer | string>,
): AsyncGenerator<JsonlItem> {
  let pending: Buffer<ArrayBufferLike> = Buffer.alloc(0);

  for await (const chunk of source) {
    const piece: Buffer<ArrayBufferLike> = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    pending =
      pending.length === 0 ? piece : Buffer.concat([pending, piece], pending.length + piece.length);

    let start = 0;
    for (;;) {
      const newline = pending.indexOf(0x0a, start);
      if (newline === -1) break;
      const item = parseLine(pending, start, newline);
      if (item) yield item;
      start = newline + 1;
    }

    pending = start === 0 ? pending : Buffer.from(pending.subarray(start));
  }

  if (pending.length > 0) {
    const item = parseLine(pending, 0, pending.length);
    if (item) yield item;
  }
}

export async function* streamJsonlFile(
  filePath: string,
  highWaterMark = JSONL_HIGH_WATER_MARK,
): AsyncGenerator<JsonlItem> {
  const dump = openDumpStream(filePath, highWaterMark);
  try {
    yield* parseJsonl(dump);
  } finally {
    dump.destroy();
  }
}

function parseLine(buffer: Buffer, start: number, newline: number): JsonlItem | null {
  let end = newline;
  if (end > start && buffer[end - 1] === 0x0d) end -= 1;
  if (end === start) return null;

  let line = buffer.toString("utf8", start, end);
  if (line.charCodeAt(0) === 0xfeff) line = line.slice(1);
  if (line.trim() === "") return null;

  try {
    return { ok: true, value: JSON.parse(line) };
  } catch {
    return { ok: false };
  }
}
