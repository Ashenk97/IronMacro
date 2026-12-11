"use client";

import { importStarterTemplates, purgeStarterTemplates, useStarterTemplates } from "@ironmacro/db";

import { isStackSlug } from "@/lib/nutrition";
import { commitDefaultStack, commitSupplementTaken } from "@/lib/nutrition-db";
import { browserOnline } from "@/lib/offline/network";
import { shouldHoldQueue, type OfflineMutation, type QueuedMutation } from "@/lib/offline/mutations";
import { readMutationQueue, writeMutationQueue } from "@/lib/offline/queue";
import { createClient } from "@/lib/supabase/client";
import { commitWorkoutSet } from "@/lib/workout-persist";

export async function flushMutationQueue(): Promise<void> {
  if (!browserOnline()) return;
  const queue = await readMutationQueue();
  if (queue.items.length === 0) return;

  const keep: QueuedMutation[] = [];
  let hold = false;
  for (const item of queue.items) {
    if (hold) {
      keep.push(item);
      continue;
    }
    try {
      await replayMutation(item.mutation);
    } catch (error) {
      if (shouldHoldQueue(error, browserOnline())) {
        hold = true;
        keep.push(item);
        continue;
      }
    }
  }

  if (keep.length !== queue.items.length) {
    await writeMutationQueue({ ...queue, items: keep });
  }
}

async function replayMutation(mutation: OfflineMutation): Promise<void> {
  if (mutation.kind === "supplement-taken") {
    await commitSupplementTaken(mutation.slug, mutation.day, mutation.taken);
    return;
  }
  if (mutation.kind === "supplement-defaults") {
    await commitDefaultStack(mutation.slugs.filter(isStackSlug));
    return;
  }
  if (mutation.kind === "starter-templates") {
    const db = createClient();
    const { data } = await db.auth.getUser();
    if (!data.user) throw new Error("Sign in to sync starter templates.");
    await importStarterTemplates(db, data.user.id, {
      split: mutation.split,
      recipe: mutation.recipe,
    });
    return;
  }
  if (mutation.kind === "starter-purge") {
    const db = createClient();
    const { data } = await db.auth.getUser();
    if (!data.user) throw new Error("Sign in to sync starter templates.");
    await purgeStarterTemplates(db, data.user.id);
    useStarterTemplates.setState({ purgePending: false });
    return;
  }
  const result = await commitWorkoutSet(mutation.input);
  if (!result.saved) throw new Error(result.notice ?? "Could not sync that set.");
}
