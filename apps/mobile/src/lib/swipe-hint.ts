export const SWIPE_HINT_STORAGE_KEY = "swipe_hint_seen_count";
export const SWIPE_HINT_LIMIT = 3;
export const SWIPE_HINT_NUDGE_PX = 28;
export const SWIPE_HINT_DELAY_MS = 1200;

export function parseSwipeHintCount(raw: string | null | undefined): number {
  if (raw == null || raw.trim() === "") return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.floor(parsed);
}

export function swipeHintAllowed(count: number): boolean {
  return count < SWIPE_HINT_LIMIT;
}

export function countAfterPeek(count: number): number {
  if (!swipeHintAllowed(count)) return SWIPE_HINT_LIMIT;
  return count + 1;
}

export function countAfterRealSwipe(): number {
  return SWIPE_HINT_LIMIT;
}
