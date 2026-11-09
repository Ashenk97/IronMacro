import assert from "node:assert/strict";
import test from "node:test";

import { dailyMacros, DEFAULT_MACRO_TARGETS, sumConsumedMeals } from "../src/daily-macros.ts";

const breakfast = { id: 1, calories: 420, protein: 32, carbs: 48, fat: 12 };
const lunch = { id: 2, calories: 680, protein: 45, carbs: 70, fat: 22 };

test("unchecked meal logs stay out of the daily total", () => {
  const total = sumConsumedMeals([breakfast, lunch], new Set());
  assert.deepEqual(total, { calories: 0, protein: 0, carbs: 0, fat: 0 });
});

test("checking a meal adds only that meal's macros", () => {
  const total = sumConsumedMeals([breakfast, lunch], new Set([1]));
  assert.deepEqual(total, {
    calories: 420,
    protein: 32,
    carbs: 48,
    fat: 12,
  });
});

test("checked meals from the day are summed together", () => {
  const summary = dailyMacros([breakfast, lunch], new Set([1, 2]));
  assert.equal(summary.calories.consumed, 1100);
  assert.equal(summary.protein.consumed, 77);
  assert.equal(summary.carbs.consumed, 118);
  assert.equal(summary.fat.consumed, 34);
  assert.equal(summary.protein.target, DEFAULT_MACRO_TARGETS.protein);
  assert.ok(Math.abs(summary.protein.ratio - 77 / 160) < 1e-10);
  assert.equal(summary.protein.fill, summary.protein.ratio);
});

test("a ring stays full when the consumed amount passes the target", () => {
  const summary = dailyMacros([{ id: 4, calories: 3000, protein: 200, carbs: 10, fat: 10 }], new Set([4]));
  assert.equal(summary.calories.fill, 1);
  assert.ok(summary.calories.ratio > 1);
  assert.equal(summary.carbs.fill, 10 / DEFAULT_MACRO_TARGETS.carbs);
});

test("a zero target does not divide the ring", () => {
  const summary = dailyMacros([breakfast], new Set([1]), {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
  });
  assert.equal(summary.calories.ratio, 0);
  assert.equal(summary.calories.fill, 0);
  assert.equal(summary.calories.consumed, 420);
});
