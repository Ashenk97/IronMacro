import { readOfflineDocument, writeOfflineDocument } from "@/lib/offline/db";
import { emptyQueue, enqueueInQueue, type MutationQueue, type OfflineMutation } from "@/lib/offline/mutations";

const QUEUE_KEY = "mutation-queue";

export async function readMutationQueue(): Promise<MutationQueue> {
  const stored = await readOfflineDocument<MutationQueue>(QUEUE_KEY);
  if (!stored || !Array.isArray(stored.items) || typeof stored.nextId !== "number") return emptyQueue();
  return stored;
}

export async function writeMutationQueue(queue: MutationQueue): Promise<void> {
  await writeOfflineDocument(QUEUE_KEY, queue);
}

export async function enqueueMutation(mutation: OfflineMutation): Promise<void> {
  const queue = await readMutationQueue();
  await writeMutationQueue(enqueueInQueue(queue, mutation, new Date().toISOString()));
}
