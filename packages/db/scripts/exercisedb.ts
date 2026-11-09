import { readFile } from "node:fs/promises";

import { fetchWithRetry } from "./http.ts";
import type { ExerciseDbExercise } from "./transform.ts";

export const EXERCISEDB_DATASET_URL = "https://oss.exercisedb.dev/api/v1/exercises";

const PAGE_LIMIT = 100;
const MAX_PAGES = 200;

interface ExerciseDbPage {
  success?: boolean;
  meta?: {
    hasNextPage?: boolean;
    nextCursor?: string | null;
  };
  data?: ExerciseDbExercise[];
}

export async function* iterateExerciseDb(
  fetchImpl: typeof fetch = fetch,
): AsyncGenerator<ExerciseDbExercise> {
  let after: string | undefined;
  const seenCursors = new Set<string>();

  for (let pageNumber = 0; pageNumber < MAX_PAGES; pageNumber += 1) {
    const url = new URL(EXERCISEDB_DATASET_URL);
    url.searchParams.set("limit", String(PAGE_LIMIT));
    if (after) url.searchParams.set("after", after);

    const response = await fetchWithRetry(url.toString(), fetchImpl);
    const payload = (await response.json()) as ExerciseDbPage | ExerciseDbExercise[];
    if (Array.isArray(payload)) {
      for (const exercise of payload) yield exercise;
      return;
    }
    if (payload.success === false) {
      throw new Error("ExerciseDB dataset request failed");
    }

    const rows = payload.data ?? [];
    if (rows.length === 0) return;
    for (const exercise of rows) yield exercise;

    const next = payload.meta?.nextCursor ?? undefined;
    if (!payload.meta?.hasNextPage || !next || next === after || seenCursors.has(next)) return;
    seenCursors.add(next);
    after = next;
  }

  throw new Error("ExerciseDB pagination exceeded 200 pages");
}

export async function readExerciseDbFile(filePath: string): Promise<ExerciseDbExercise[]> {
  const payload = JSON.parse(await readFile(filePath, "utf8")) as
    | ExerciseDbExercise[]
    | { data?: ExerciseDbExercise[] };
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.data)) return payload.data;
  throw new Error("ExerciseDB file must be a JSON array or an object with a data array");
}
