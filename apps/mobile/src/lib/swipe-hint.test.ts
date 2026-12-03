import assert from "node:assert/strict";
import test from "node:test";

import {
  SWIPE_HINT_DELAY_MS,
  SWIPE_HINT_NUDGE_PX,
  SWIPE_HINT_STORAGE_KEY,
  countAfterPeek,
  countAfterRealSwipe,
  parseSwipeHintCount,
  swipeHintAllowed,
} from "./swipe-hint.ts";

test("a missing counter counts as unseen", () => {
  assert.equal(parseSwipeHintCount(null), 0);
  assert.equal(parseSwipeHintCount(undefined), 0);
  assert.equal(parseSwipeHintCount(""), 0);
  assert.equal(parseSwipeHintCount("nope"), 0);
  assert.equal(parseSwipeHintCount("-1"), 0);
});

test("the peek runs only while the counter is under 3", () => {
  assert.equal(swipeHintAllowed(0), true);
  assert.equal(swipeHintAllowed(2), true);
  assert.equal(swipeHintAllowed(3), false);
  assert.equal(countAfterPeek(0), 1);
  assert.equal(countAfterPeek(2), 3);
  assert.equal(countAfterPeek(3), 3);
  assert.equal(parseSwipeHintCount("2"), 2);
});

test("a real swipe locks the counter so later mounts stay still", () => {
  assert.equal(countAfterRealSwipe(), 3);
  assert.equal(swipeHintAllowed(countAfterRealSwipe()), false);
});

test("the nudge is a 28px peek stored under swipe_hint_seen_count", () => {
  assert.equal(SWIPE_HINT_STORAGE_KEY, "swipe_hint_seen_count");
  assert.equal(SWIPE_HINT_NUDGE_PX, 28);
  assert.equal(SWIPE_HINT_DELAY_MS, 1200);
});
