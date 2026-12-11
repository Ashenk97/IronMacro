"use client";

import {
  getStarterTemplateCounts,
  importStarterTemplates,
  listStarterTemplates,
  purgeStarterTemplates,
  starterLibraryIsEmpty,
  starterRemovalNames,
  useStarterTemplates,
  type HydratedSplit,
  type StarterSelection,
  type StarterTemplateCounts,
} from "@ironmacro/db";

import { writeBatchDraft } from "@/lib/offline/batch-draft";
import { deleteOfflineDocument, readOfflineDocument, writeOfflineDocument } from "@/lib/offline/db";
import { shouldHoldQueue } from "@/lib/offline/mutations";
import { browserOnline } from "@/lib/offline/network";
import { enqueueMutation, readMutationQueue } from "@/lib/offline/queue";
import { createClient } from "@/lib/supabase/client";

const SPLIT_KEY = "starter-split";

/** After web_core_v1 finishes or is skipped, open the importer when both libraries are empty. */
export async function offerStarterTemplatesIfEmpty(): Promise<void> {
  try {
    const db = createClient();
    const { data } = await db.auth.getUser();
    const userId = data.user?.id;
    if (!userId) return;
    if (await starterLibraryIsEmpty(db, userId)) useStarterTemplates.getState().openOffer();
  } catch {
    // An unreadable library stays closed. Tutorials & guides still opens the importer.
  }
}

export async function importSelectedTemplates(selection: StarterSelection): Promise<void> {
  if (!selection.split && !selection.recipe) return;
  const hydrated = useStarterTemplates.getState().hydrate(selection);
  await persistHydration(hydrated.split, hydrated.batch);
  const queued = { kind: "starter-templates" as const, split: selection.split, recipe: selection.recipe };
  try {
    if (!browserOnline()) {
      await enqueueMutation(queued);
      return;
    }
    const db = createClient();
    const { data } = await db.auth.getUser();
    if (!data.user) {
      await enqueueMutation(queued);
      return;
    }
    await importStarterTemplates(db, data.user.id, selection);
  } catch (error) {
    if (shouldHoldQueue(error, browserOnline())) await enqueueMutation(queued);
  }
}

export async function loadStarterActivity(): Promise<{
  counts: StarterTemplateCounts;
  purgePending: boolean;
}> {
  const queue = await readMutationQueue();
  const purgePending = queue.items.some((item) => item.mutation.kind === "starter-purge");
  if (purgePending || !browserOnline()) {
    return { counts: { templatesCount: 0, recipesCount: 0 }, purgePending };
  }
  try {
    const db = createClient();
    const { data } = await db.auth.getUser();
    if (!data.user) return { counts: { templatesCount: 0, recipesCount: 0 }, purgePending: false };
    return { counts: await getStarterTemplateCounts(db, data.user.id), purgePending: false };
  } catch {
    return { counts: { templatesCount: 0, recipesCount: 0 }, purgePending };
  }
}

export async function loadStarterRemovalNames(): Promise<string[]> {
  const local = useStarterTemplates.getState();
  const fallback = {
    splitName: local.split?.name ?? null,
    recipeName: local.batch?.name ?? null,
  };
  try {
    if (!browserOnline()) return starterRemovalNames({ templates: [], recipes: [] }, fallback);
    const db = createClient();
    const { data } = await db.auth.getUser();
    if (!data.user) return starterRemovalNames({ templates: [], recipes: [] }, fallback);
    const listed = await listStarterTemplates(db, data.user.id);
    return starterRemovalNames(listed, fallback);
  } catch {
    return starterRemovalNames({ templates: [], recipes: [] }, fallback);
  }
}

export async function purgeSelectedStarters(): Promise<void> {
  useStarterTemplates.getState().applyCleanSlate();
  await deleteOfflineDocument(SPLIT_KEY);
  await deleteOfflineDocument("batch-prep");
  const queued = { kind: "starter-purge" as const };
  try {
    if (!browserOnline()) {
      await enqueueMutation(queued);
      return;
    }
    const db = createClient();
    const { data } = await db.auth.getUser();
    if (!data.user) {
      await enqueueMutation(queued);
      return;
    }
    await purgeStarterTemplates(db, data.user.id);
    useStarterTemplates.setState({ purgePending: false });
  } catch (error) {
    if (shouldHoldQueue(error, browserOnline())) await enqueueMutation(queued);
    else useStarterTemplates.setState({ purgePending: false });
  }
}

export async function restoreStarterSplit(): Promise<void> {
  const stored = await readOfflineDocument<HydratedSplit>(SPLIT_KEY);
  if (!stored || stored.slug !== "hypertrophy-ppl" || !Array.isArray(stored.days)) return;
  useStarterTemplates.setState((state) => ({ split: state.split ?? stored }));
}

async function persistHydration(
  split: HydratedSplit | null,
  batch: { jars: number; lines: { id: number; name: string; amount: number; unit: "g" | "ml"; servingSize: number; servingUnit: string; calories: number; protein: number; carbs: number; fat: number; fiber: number }[] } | null,
): Promise<void> {
  if (split) await writeOfflineDocument(SPLIT_KEY, split);
  if (!batch) return;
  await writeBatchDraft({
    jars: batch.jars,
    lines: batch.lines.map((line) => ({
      food: {
        id: line.id,
        name: line.name,
        brand: null,
        servingSize: line.servingSize,
        servingUnit: line.servingUnit,
        calories: line.calories,
        protein: line.protein,
        carbs: line.carbs,
        fat: line.fat,
        fiber: line.fiber,
      },
      amount: String(line.amount),
      unit: line.unit,
    })),
  });
}
