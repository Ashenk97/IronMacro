import assert from "node:assert/strict";
import test from "node:test";

import { uncheckedDefaultIds } from "./daily-stack.ts";
import { DEFAULT_DAILY_STACK } from "./nutrition.ts";

test("the suggested daily stack is the six everyday supplements", () => {
  assert.deepEqual(DEFAULT_DAILY_STACK, [
    "multivitamin",
    "vitamin-d3",
    "magnesium",
    "fish-oil",
    "ashwagandha",
    "creatine",
  ]);
});

test("only missing defaults are inserted, and an existing check is left alone", () => {
  assert.deepEqual(uncheckedDefaultIds([1, 2, 3], [2]), [1, 3]);
  assert.deepEqual(uncheckedDefaultIds([1, 1, 2], [1, 2]), []);
});
