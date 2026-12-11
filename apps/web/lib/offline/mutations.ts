export type OfflineMutation =
  | { kind: "supplement-taken"; slug: string; day: string; taken: boolean }
  | { kind: "supplement-defaults"; slugs: string[] }
  | { kind: "workout-set"; input: WorkoutSetMutation }
  | { kind: "starter-templates"; split: boolean; recipe: boolean }
  | { kind: "starter-purge" };

export interface WorkoutSetMutation {
  exerciseId: number;
  exerciseName: string;
  weightKg: number;
  reps: number;
  setKind: "working" | "dropset";
  setNumber?: number;
}

export interface QueuedMutation {
  id: number;
  mutation: OfflineMutation;
  createdAt: string;
}

export interface MutationQueue {
  nextId: number;
  items: QueuedMutation[];
}

export function emptyQueue(): MutationQueue {
  return { nextId: 1, items: [] };
}

export function mutationKey(mutation: OfflineMutation): string | null {
  if (mutation.kind === "supplement-taken") return `taken:${mutation.day}:${mutation.slug}`;
  if (mutation.kind === "supplement-defaults") return "defaults";
  if (mutation.kind === "starter-templates") return "starter-templates";
  if (mutation.kind === "starter-purge") return "starter-purge";
  return null;
}

export function enqueueInQueue(queue: MutationQueue, mutation: OfflineMutation, createdAt: string): MutationQueue {
  const incoming = mergeQueuedStarter(queue, mutation);
  const key = mutationKey(incoming);
  const withoutOpposite = dropOppositeStarter(queue.items, incoming);
  const item: QueuedMutation = { id: queue.nextId, mutation: incoming, createdAt };
  const items = key
    ? [...withoutOpposite.filter((entry) => mutationKey(entry.mutation) !== key), item]
    : [...withoutOpposite, item];
  return { nextId: queue.nextId + 1, items };
}

function dropOppositeStarter(items: QueuedMutation[], mutation: OfflineMutation): QueuedMutation[] {
  if (mutation.kind === "starter-purge") {
    return items.filter((entry) => entry.mutation.kind !== "starter-templates");
  }
  if (mutation.kind === "starter-templates") {
    return items.filter((entry) => entry.mutation.kind !== "starter-purge");
  }
  return items;
}

export function isRetryableOffline(error: unknown, online = true): boolean {
  if (!online) return true;
  const name = readField(error, "name");
  const message = readField(error, "message");
  if (name === "TypeError") return true;
  if (/AuthRetryableFetchError|NetworkError|FetchError/i.test(name)) return true;
  return /failed to fetch|networkerror|network request failed|load failed|offline|internet connection appears to be offline|timeout/i.test(
    message,
  );
}

/** Keep a queued write when the network is down or the session is missing, so a later sign-in can replay it. */
export function shouldHoldQueue(error: unknown, online = true): boolean {
  if (isRetryableOffline(error, online)) return true;
  return /sign in/i.test(readField(error, "message"));
}

function mergeQueuedStarter(queue: MutationQueue, mutation: OfflineMutation): OfflineMutation {
  if (mutation.kind !== "starter-templates") return mutation;
  const previous = queue.items.find((entry) => entry.mutation.kind === "starter-templates");
  if (!previous || previous.mutation.kind !== "starter-templates") return mutation;
  return {
    kind: "starter-templates",
    split: previous.mutation.split || mutation.split,
    recipe: previous.mutation.recipe || mutation.recipe,
  };
}

function readField(error: unknown, field: "name" | "message"): string {
  if (!error || typeof error !== "object" || !(field in error)) return "";
  const value = (error as Record<string, unknown>)[field];
  return typeof value === "string" ? value : "";
}
