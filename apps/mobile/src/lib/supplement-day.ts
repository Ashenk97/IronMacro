import AsyncStorage from "@react-native-async-storage/async-storage";
import { sandboxReplaceTaken, sandboxTakenSlugs, useSandbox } from "@ironmacro/db";

import { DEFAULT_DAILY_STACK, isStackSlug, localDateISO } from "@/lib/nutrition";

const KEY_PREFIX = "ironmacro:supplements:";

type Listener = (day: string, taken: ReadonlySet<string>) => void;

const listeners = new Set<Listener>();

function storageKey(day: string): string {
  return `${KEY_PREFIX}${day}`;
}

export function subscribeSupplementDay(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(day: string, taken: ReadonlySet<string>): void {
  for (const listener of listeners) listener(day, taken);
}

export async function loadSupplementTaken(day = localDateISO()): Promise<Set<string>> {
  if (useSandbox.getState().isSandboxMode) {
    return new Set(sandboxTakenSlugs(day).filter(isStackSlug));
  }
  const raw = await AsyncStorage.getItem(storageKey(day));
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((slug): slug is string => typeof slug === "string" && isStackSlug(slug)));
  } catch {
    return new Set();
  }
}

async function writeTaken(day: string, taken: Set<string>): Promise<void> {
  if (useSandbox.getState().isSandboxMode) {
    sandboxReplaceTaken(day, [...taken]);
    publish(day, taken);
  } else {
    await AsyncStorage.setItem(storageKey(day), JSON.stringify([...taken]));
    publish(day, taken);
  }
  const { refreshHomeWidgets } = await import("@/lib/widgets/refresh");
  void refreshHomeWidgets();
}

export async function toggleSupplementTaken(slug: string, day = localDateISO()): Promise<boolean> {
  if (!isStackSlug(slug)) return false;
  const taken = await loadSupplementTaken(day);
  if (taken.has(slug)) taken.delete(slug);
  else taken.add(slug);
  await writeTaken(day, taken);
  return taken.has(slug);
}

/** Check or clear the default daily stack in one pass (mirrors web Cmd+K). */
export async function toggleDailySupplements(day = localDateISO()): Promise<"checked" | "cleared"> {
  const taken = await loadSupplementTaken(day);
  const allTaken = DEFAULT_DAILY_STACK.every((slug) => taken.has(slug));
  for (const slug of DEFAULT_DAILY_STACK) {
    if (allTaken) taken.delete(slug);
    else taken.add(slug);
  }
  await writeTaken(day, taken);
  return allTaken ? "cleared" : "checked";
}
