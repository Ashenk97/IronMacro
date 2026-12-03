import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_MACRO_TARGETS } from "../src/daily-macros.ts";
import {
  adherenceScore,
  buildConsistencyDays,
  CONSISTENCY_CELL_PX,
  CONSISTENCY_CELL_RX,
  CONSISTENCY_COLUMNS,
  CONSISTENCY_QUERY_DAYS,
  CONSISTENCY_SCORE_FILL,
  CONSISTENCY_SCORE_ZERO_STROKE,
  consistencyCellPaint,
  consistencyColumns,
  consistencyGridSize,
  consistencyMonthLabels,
  consistencyQueryRange,
  readMacroTargets,
  type AdherenceInput,
} from "../src/consistency-matrix.ts";

test("adherence score is the sum of the four protocol checks", () => {
  const flags = [false, true] as const;
  for (const mealsLogged of flags) {
    for (const proteinHit of flags) {
      for (const stackComplete of flags) {
        for (const workoutLogged of flags) {
          const input: AdherenceInput = {
            calories: mealsLogged ? 2200 : 0,
            calorieTarget: 2200,
            protein: proteinHit ? 160 : 0,
            proteinTarget: 160,
            mealsLogged,
            stackComplete,
            workoutLogged,
          };
          const expected =
            Number(mealsLogged) + Number(proteinHit) + Number(stackComplete) + Number(workoutLogged);
          assert.equal(adherenceScore(input), expected);
        }
      }
    }
  }
});

test("calorie point uses an inclusive 10% band and requires a logged meal", () => {
  const base: AdherenceInput = {
    calories: 1800,
    calorieTarget: 2000,
    protein: 0,
    proteinTarget: 160,
    mealsLogged: true,
    stackComplete: false,
    workoutLogged: false,
  };
  assert.equal(adherenceScore(base), 1);
  assert.equal(adherenceScore({ ...base, calories: 2200 }), 1);
  assert.equal(adherenceScore({ ...base, calories: 1799 }), 0);
  assert.equal(adherenceScore({ ...base, calories: 2201 }), 0);
  assert.equal(adherenceScore({ ...base, calories: 2000, mealsLogged: false }), 0);
  assert.equal(adherenceScore({ ...base, calorieTarget: 0 }), 0);
});

test("protein point is awarded only at or above the target", () => {
  const base: AdherenceInput = {
    calories: 0,
    calorieTarget: 2000,
    protein: 160,
    proteinTarget: 160,
    mealsLogged: false,
    stackComplete: false,
    workoutLogged: false,
  };
  assert.equal(adherenceScore(base), 1);
  assert.equal(adherenceScore({ ...base, protein: 159.9 }), 0);
  assert.equal(adherenceScore({ ...base, proteinTarget: 0 }), 0);
});

test("cell paint keeps the accent on a perfect day", () => {
  assert.equal(CONSISTENCY_COLUMNS, 52);
  assert.equal(CONSISTENCY_CELL_PX, 11);
  assert.equal(CONSISTENCY_CELL_RX, 2);
  const empty = consistencyCellPaint(0);
  assert.equal(empty.fill, "#0A0A0A");
  assert.equal(empty.stroke, CONSISTENCY_SCORE_ZERO_STROKE);
  assert.equal(empty.stroke, "#18181B");
  assert.equal(empty.strokeWidth, 1);
  assert.equal(consistencyCellPaint(1).fill, CONSISTENCY_SCORE_FILL[1]);
  assert.equal(consistencyCellPaint(1).fill, "#27272A");
  assert.equal(consistencyCellPaint(2).fill, "#52525B");
  assert.equal(consistencyCellPaint(3).fill, "#A1A1AA");
  assert.equal(consistencyCellPaint(1).strokeWidth, 0);
  assert.equal(consistencyCellPaint(4).fill, "var(--accent)");
  assert.equal(consistencyCellPaint(4).strokeWidth, 0);
  const size = consistencyGridSize();
  assert.equal(size.cell, 11);
  assert.equal(size.rx, 2);
  assert.equal(size.width, 52 * 11 + 51 * size.gap);
  assert.equal(size.height, 7 * 11 + 6 * size.gap);
});

test("the grid is 52 Monday columns inside a 365-day query", () => {
  const today = new Date(2026, 11, 3);
  const columns = consistencyColumns(today);
  assert.equal(columns.length, 52);
  assert.equal(columns[0]?.length, 7);
  assert.deepEqual(columns[51], ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03"]);
  const first = columns[0]?.[0];
  assert.ok(first);
  const [year, month, day] = first.split("-").map(Number);
  assert.equal(new Date(year ?? 0, (month ?? 1) - 1, day).getDay(), 1);
  for (const column of columns) {
    assert.ok(column.length >= 1 && column.length <= 7);
    for (const date of column) assert.ok(date <= "2026-12-03");
  }

  const range = consistencyQueryRange(today);
  assert.equal(range.end, "2026-12-03");
  const start = new Date(Date.UTC(2026, 11, 3) - (CONSISTENCY_QUERY_DAYS - 1) * 86_400_000);
  assert.equal(range.start, start.toISOString().slice(0, 10));
  assert.equal(CONSISTENCY_QUERY_DAYS, 365);

  const labels = consistencyMonthLabels(columns);
  assert.equal(labels.length, 52);
  assert.equal(labels[0], "Dec");
  assert.equal(labels[1], null);
  const months = labels.filter((label) => label != null);
  assert.ok(months.length >= 12 && months.length <= 13);
});

test("daily rows sum into one score", () => {
  const days = buildConsistencyDays(["2026-12-03", "2026-12-02"], {
    calorieTarget: 2000,
    proteinTarget: 100,
    requiredSupplementIds: [1, 2, 3],
    meals: [
      { eatenOn: "2026-12-03", calories: 1000, protein: 40, carbs: 10, fat: 5 },
      { eatenOn: "2026-12-03", calories: 1000, protein: 60, carbs: 20, fat: 5 },
    ],
    supplements: [
      { takenOn: "2026-12-03", supplementId: 1, taken: true },
      { takenOn: "2026-12-03", supplementId: 2, taken: true },
      { takenOn: "2026-12-03", supplementId: 3, taken: false },
    ],
    workouts: [
      { performedOn: "2026-12-03", tonnageKg: 100 },
      { performedOn: "2026-12-03", tonnageKg: 50 },
    ],
  });

  assert.equal(days[0]?.score, 3);
  assert.equal(days[0]?.calories, 2000);
  assert.equal(days[0]?.protein, 100);
  assert.equal(days[0]?.carbs, 30);
  assert.equal(days[0]?.fat, 10);
  assert.equal(days[0]?.tonnageKg, 150);
  assert.equal(days[0]?.stackComplete, false);
  assert.equal(days[0]?.workoutLogged, true);
  assert.equal(days[1]?.score, 0);
  assert.equal(days[1]?.tonnageKg, 0);
});

test("a finished stack is the fourth point and missing targets fall back", () => {
  const [day] = buildConsistencyDays(["2026-12-03"], {
    calorieTarget: 2000,
    proteinTarget: 100,
    requiredSupplementIds: [7, 7, 8],
    meals: [{ eatenOn: "2026-12-03", calories: 2000, protein: 100, carbs: 1, fat: 1 }],
    supplements: [
      { takenOn: "2026-12-03", supplementId: 7, taken: true },
      { takenOn: "2026-12-03", supplementId: 8, taken: true },
    ],
    workouts: [{ performedOn: "2026-12-03", tonnageKg: 10 }],
  });
  assert.equal(day?.score, 4);
  assert.equal(day?.stackComplete, true);

  assert.deepEqual(readMacroTargets(null), {
    calories: DEFAULT_MACRO_TARGETS.calories,
    protein: DEFAULT_MACRO_TARGETS.protein,
  });
  assert.deepEqual(readMacroTargets({ onboarding: { targetCalories: 1800, protein: 140 } }), {
    calories: 1800,
    protein: 140,
  });
  assert.deepEqual(readMacroTargets({ onboarding: { targetCalories: "1900", protein: 0 } }), {
    calories: 1900,
    protein: DEFAULT_MACRO_TARGETS.protein,
  });
});
