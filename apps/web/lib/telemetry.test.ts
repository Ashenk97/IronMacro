import assert from "node:assert/strict";
import test from "node:test";

import { activeSplit, applyMealToAverage, formatBudget, formatSplit, remaining } from "./telemetry.ts";

test("the split is push pull legs with Sunday off, in a 4-week meso", () => {
  assert.equal(activeSplit(new Date(2026, 10, 30)).day, "PUSH");
  assert.equal(activeSplit(new Date(2026, 11, 1)).day, "PULL");
  assert.equal(activeSplit(new Date(2026, 11, 2)).day, "LEGS");
  assert.equal(activeSplit(new Date(2026, 11, 3)).day, "PUSH");
  assert.equal(activeSplit(new Date(2026, 11, 6)).day, "REST");

  const thursday = activeSplit(new Date(2026, 11, 3));
  assert.ok(thursday.week >= 1 && thursday.week <= 4);
  assert.equal(formatSplit(thursday), `PUSH · WEEK ${thursday.week}`);
});

test("remaining budget clamps at zero and formats the telemetry strip", () => {
  assert.equal(remaining(92, 160), 68);
  assert.equal(remaining(2300, 2200), 0);
  assert.equal(remaining(Number.NaN, 2200), 0);
  assert.equal(formatBudget(68.4, 740.2), "68G PRO · 740 KCAL LEFT");
  assert.equal(formatBudget(-4, 0), "0G PRO · 0 KCAL LEFT");
});

test("a logged meal moves the horizon average the rings animate from", () => {
  const first = applyMealToAverage(
    { calories: 0, protein: 0, carbs: 0, fat: 0, daysWithLogs: 0 },
    { calories: 400, protein: 30, carbs: 40, fat: 10, addsDay: true },
  );
  assert.equal(first.daysWithLogs, 1);
  assert.equal(first.protein, 30);
  assert.equal(first.calories, 400);

  const second = applyMealToAverage(first, { calories: 200, protein: 20, carbs: 10, fat: 5 });
  assert.equal(second.daysWithLogs, 1);
  assert.equal(second.protein, 50);
  assert.equal(second.calories, 600);

  const cleared = applyMealToAverage(second, {
    calories: -600,
    protein: -50,
    carbs: -50,
    fat: -15,
    removesDay: true,
  });
  assert.deepEqual(cleared, { calories: 0, protein: 0, carbs: 0, fat: 0, daysWithLogs: 0 });
});
