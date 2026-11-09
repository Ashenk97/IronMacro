import assert from "node:assert/strict";
import test from "node:test";

import { swipeDecision } from "./swipe-action.ts";

test("a left swipe past half the row deletes", () => {
  assert.equal(swipeDecision(-160, 300, true), "delete");
  assert.equal(swipeDecision(-149, 300, true), "cancel");
});

test("a right swipe on a completed set duplicates before the delete threshold", () => {
  assert.equal(swipeDecision(80, 300, true), "duplicate");
  assert.equal(swipeDecision(70, 300, true), "cancel");
  assert.equal(swipeDecision(200, 300, false), "cancel");
});
