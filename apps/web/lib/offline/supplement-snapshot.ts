import { readOfflineDocument, writeOfflineDocument } from "@/lib/offline/db";
import type { SupplementDay } from "@/lib/nutrition-db";

function snapshotKey(day: string): string {
  return `supplement:${day}`;
}

export async function readSupplementSnapshot(day: string): Promise<SupplementDay | null> {
  const value = await readOfflineDocument<SupplementDay>(snapshotKey(day));
  if (!value || typeof value !== "object" || !value.taken || typeof value.taken !== "object") return null;
  return value;
}

export async function writeSupplementSnapshot(day: string, snapshot: SupplementDay): Promise<void> {
  await writeOfflineDocument(snapshotKey(day), snapshot);
}

export async function rememberSupplementTaken(day: string, slug: string, taken: boolean): Promise<void> {
  const current = (await readSupplementSnapshot(day)) ?? emptySignedInSnapshot();
  await writeSupplementSnapshot(day, {
    ...current,
    taken: { ...current.taken, [slug]: taken },
    notice: null,
  });
}

export async function rememberSupplementDefaults(day: string, slugs: readonly string[]): Promise<void> {
  const current = (await readSupplementSnapshot(day)) ?? emptySignedInSnapshot();
  await writeSupplementSnapshot(day, {
    ...current,
    savedDefaults: [...slugs] as SupplementDay["savedDefaults"],
    stackSaved: true,
    notice: null,
  });
}

function emptySignedInSnapshot(): SupplementDay {
  return {
    configured: true,
    signedIn: true,
    taken: {},
    savedDefaults: [],
    stackSaved: false,
    notice: null,
  };
}
