import assert from "node:assert/strict";
import test from "node:test";

import {
  countTaken,
  formatSupplementStatus,
  nextScheduledSplit,
  remainingAmount,
  remainingMacros,
} from "./snapshot.ts";

const STACK = [
  "multivitamin",
  "vitamin-d3",
  "magnesium",
  "fish-oil",
  "ashwagandha",
  "creatine",
  "pre-workout",
];

test("remaining macros count only checked meals and stop at zero", () => {
  const figures = remainingMacros(
    [
      { id: 1, calories: 500, protein: 40 },
      { id: 2, calories: 1800, protein: 130 },
    ],
    new Set([1]),
    { calories: 2200, protein: 160 },
  );
  assert.equal(figures.protein, "120");
  assert.equal(figures.calories, "1700");
  assert.equal(remainingAmount(2300, 2200), 0);
  assert.equal(remainingAmount(Number.NaN, 160), 0);
});

test("supplement status is the checked count over the full stack", () => {
  assert.equal(countTaken(["creatine", "creatine", "unknown", "fish-oil"], STACK), 2);
  assert.equal(formatSupplementStatus(5, 7), "5/7 TAKEN");
  assert.equal(formatSupplementStatus(9, 7), "7/7 TAKEN");
});

test("the next split skips Sunday rest", () => {
  const wednesday = nextScheduledSplit(new Date(2026, 11, 9));
  assert.equal(wednesday.label, "THU · PUSH");
  assert.match(wednesday.weekLabel, /^WEEK [1-4]$/);

  const saturday = nextScheduledSplit(new Date(2026, 11, 12));
  assert.equal(saturday.label, "MON · PUSH");

  const sunday = nextScheduledSplit(new Date(2026, 11, 13));
  assert.equal(sunday.label, "MON · PUSH");
});
