export type SwipeDecision = "delete" | "duplicate" | "cancel";

export const DELETE_SWIPE_RATIO = 0.5;
export const DUPLICATE_SWIPE_RATIO = 0.25;

export function swipeDecision(translationX: number, width: number, allowDuplicate: boolean): SwipeDecision {
  "worklet";
  if (!(width > 0)) return "cancel";
  if (translationX <= -width * DELETE_SWIPE_RATIO) return "delete";
  if (allowDuplicate && translationX >= width * DUPLICATE_SWIPE_RATIO) return "duplicate";
  return "cancel";
}
