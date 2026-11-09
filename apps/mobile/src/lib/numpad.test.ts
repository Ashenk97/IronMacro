import assert from "node:assert/strict";
import test from "node:test";

import { weightIncreased } from "./numpad.ts";

test("a larger weight counts as an increment", () => {
  assert.equal(weightIncreased("", "1"), true);
  assert.equal(weightIncreased("9", "9.5"), true);
  assert.equal(weightIncreased("60", "65"), true);
});

test("a smaller or unchanged weight does not count as an increment", () => {
  assert.equal(weightIncreased("65", "6"), false);
  assert.equal(weightIncreased("9", "9."), false);
  assert.equal(weightIncreased("20", "20"), false);
  assert.equal(weightIncreased("20", ""), false);
});
