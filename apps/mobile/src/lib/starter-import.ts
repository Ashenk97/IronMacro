import {
  getStarterTemplateCounts,
  importStarterTemplates,
  listStarterTemplates,
  purgeStarterTemplates,
  starterLibraryIsEmpty,
  starterRemovalNames,
  useStarterTemplates,
  type StarterSelection,
  type StarterTemplateCounts,
} from "@ironmacro/db";

import { deviceIsOnlineNow } from "@/lib/session-recovery/network";
import { markStarterQueueSynced, readStarterQueue, writeStarterPurge, writeStarterQueue } from "@/lib/starter-queue";
import { supabase } from "@/lib/supabase";

/** After mobile_core_v1 finishes or is dismissed, open the sheet when both libraries are empty. */
export async function offerStarterTemplatesIfEmpty(): Promise<void> {
  try {
    if (!supabase) {
      const local = useStarterTemplates.getState();
      if (!local.split && !local.batch) local.openOffer();
      return;
    }
    const { data } = await supabase.auth.getUser();
    const userId = data.user?.id;
    if (!userId) return;
    if (await starterLibraryIsEmpty(supabase, userId)) useStarterTemplates.getState().openOffer();
  } catch {
    // An unreadable library stays closed. Tutorials & guides still opens the importer.
  }
}

export async function importSelectedTemplates(selection: StarterSelection): Promise<void> {
  if (!selection.split && !selection.recipe) return;
  const hydrated = useStarterTemplates.getState().hydrate(selection);
  const current = await readStarterQueue();
  await writeStarterQueue(current, selection, hydrated);
  await flushStarterQueue();
}

export async function loadStarterActivity(): Promise<{
  counts: StarterTemplateCounts;
  purgePending: boolean;
}> {
  const stored = await readStarterQueue();
  const purgePending = stored?.pending === true && stored.purge;
  if (purgePending || !supabase || !(await deviceIsOnlineNow())) {
    return { counts: { templatesCount: 0, recipesCount: 0 }, purgePending };
  }
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { counts: { templatesCount: 0, recipesCount: 0 }, purgePending: false };
    return { counts: await getStarterTemplateCounts(supabase, data.user.id), purgePending: false };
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
    if (!supabase || !(await deviceIsOnlineNow())) {
      return starterRemovalNames({ templates: [], recipes: [] }, fallback);
    }
    const { data } = await supabase.auth.getUser();
    if (!data.user) return starterRemovalNames({ templates: [], recipes: [] }, fallback);
    const listed = await listStarterTemplates(supabase, data.user.id);
    return starterRemovalNames(listed, fallback);
  } catch {
    return starterRemovalNames({ templates: [], recipes: [] }, fallback);
  }
}

export async function purgeSelectedStarters(): Promise<void> {
  useStarterTemplates.getState().applyCleanSlate();
  await writeStarterPurge();
  await flushStarterQueue();
}

export async function restoreStarterTemplates(): Promise<void> {
  const stored = await readStarterQueue();
  if (!stored || stored.purge) return;
  useStarterTemplates.setState((state) => ({
    split: state.split ?? stored.split,
    batch: state.batch ?? stored.batch,
  }));
}

export async function flushStarterQueue(): Promise<void> {
  const stored = await readStarterQueue();
  if (!stored?.pending || !supabase) return;
  if (!(await deviceIsOnlineNow())) return;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  if (stored.purge) {
    await purgeStarterTemplates(supabase, data.user.id);
    useStarterTemplates.setState({ purgePending: false });
  } else {
    await importStarterTemplates(supabase, data.user.id, stored.selection);
  }
  await markStarterQueueSynced();
}
