import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  SWIPE_HINT_LIMIT,
  SWIPE_HINT_STORAGE_KEY,
  countAfterPeek,
  countAfterRealSwipe,
  parseSwipeHintCount,
  swipeHintAllowed,
} from "@/lib/swipe-hint";

type DismissListener = () => void;

const dismissListeners = new Set<DismissListener>();

let memory: number | null = null;
let loading: Promise<number> | null = null;

export function currentSwipeHintCount(): number | null {
  return memory;
}

export function subscribeSwipeHintDismiss(listener: DismissListener): () => void {
  dismissListeners.add(listener);
  return () => {
    dismissListeners.delete(listener);
  };
}

export function readSwipeHintCount(): Promise<number> {
  if (memory != null) return Promise.resolve(memory);
  if (!loading) {
    loading = AsyncStorage.getItem(SWIPE_HINT_STORAGE_KEY)
      .then((raw) => {
        const stored = parseSwipeHintCount(raw);
        memory = memory == null ? stored : Math.max(memory, stored);
        return memory;
      })
      .catch(() => {
        memory = memory ?? 0;
        return memory;
      });
  }
  return loading;
}

export async function recordSwipeHintPeek(seen: number): Promise<void> {
  if (!swipeHintAllowed(memory ?? seen)) return;
  memory = Math.max(memory ?? 0, countAfterPeek(seen));
  await persist(memory);
}

export async function dismissSwipeHint(): Promise<void> {
  memory = countAfterRealSwipe();
  for (const listener of dismissListeners) listener();
  await persist(SWIPE_HINT_LIMIT);
}

async function persist(count: number): Promise<void> {
  try {
    await AsyncStorage.setItem(SWIPE_HINT_STORAGE_KEY, String(count));
  } catch {
    // The in-memory counter still gates this session if the write fails.
  }
  if (memory != null && memory !== count) await persist(memory);
}
