import { describe, expect, it } from "vitest";

import { computeTrueTdee, KCAL_PER_KG_TISSUE } from "../src/adaptive-tdee.ts";
import { loadBarbell, SLEEVE_PLATE_CAPACITY } from "../src/barbell-loader.ts";
import { bodyweightEma, emaAlpha } from "../src/body-composition.ts";
import { aggregateGroceryList } from "../src/grocery.ts";
import { brzyckiOneRepMax, estimatedOneRepMax } from "../src/personal-records.ts";
import { normalizeToMetric } from "../src/unit-normalize.ts";

describe("barbell plate greedy loader", () => {
  it("refuses a 15 kg target on a 20 kg bar without inventing a negative sleeve", () => {
    const load = loadBarbell(15, 20);

    expect(load.perSide).toEqual([]);
    expect(load.exact).toBe(false);
    expect(load.loadedKg).toBe(20);
    expect(load.remainderKg).toBe(0);
    expect(load.message).toMatch(/20 kg bar is heavier than the 15 kg target/);
    expect(load.message).not.toMatch(/overflow/i);
    expectFinite(load.loadedKg, load.remainderKg);
  });

  it("leaves 1.25 kg over on a 61.25 kg target because plates are paired in 2.5 kg steps", () => {
    const load = loadBarbell(61.25, 20);

    expect(load.exact).toBe(false);
    expect(load.perSide.map((plate) => plate.kg)).toEqual([20]);
    expect(load.loadedKg).toBe(60);
    expect(load.remainderKg).toBe(1.25);
    expect(load.message).toMatch(/1\.25 kg is left over/);
    expectFinite(load.loadedKg, load.remainderKg);
  });

  it("uses the 1.25 kg micro plate when 62.5 kg splits evenly", () => {
    const load = loadBarbell(62.5, 20);

    expect(load.exact).toBe(true);
    expect(load.perSide.map((plate) => plate.kg)).toEqual([20, 1.25]);
    expect(load.loadedKg).toBe(62.5);
    expect(load.remainderKg).toBe(0);
    expect(load.perSide[0]?.order).toBe(1);
    expect(load.perSide[1]?.order).toBe(2);
  });

  it("warns when the greedy stack is longer than the sleeve", () => {
    const platesPerSide = SLEEVE_PLATE_CAPACITY + 1;
    const targetKg = 20 + (platesPerSide * 25 * 2);
    const load = loadBarbell(targetKg, 20);

    expect(load.perSide).toHaveLength(platesPerSide);
    expect(load.perSide.every((plate) => plate.kg === 25)).toBe(true);
    expect(load.exact).toBe(true);
    expect(load.message).toBe(
      "Each side is 25 kg, then 25 kg, then 25 kg, then 25 kg, then 25 kg, then 25 kg, then 25 kg, then 25 kg, then 25 kg, then 25 kg, then 25 kg, then 25 kg, then 25 kg. Slide the 25 kg plate on first, against the collar. The sleeve holds 12 plates. 1 plate overflows the sleeve.",
    );
    expectFinite(load.loadedKg, load.remainderKg);
  });

  it("rejects non-finite targets", () => {
    for (const target of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const load = loadBarbell(target, 20);
      expect(load.perSide).toEqual([]);
      expect(load.message).toMatch(/zero or more/);
      expect(load.message).not.toMatch(/NaN|Infinity/);
    }
  });
});

describe("Epley and Brzycki 1RM boundaries", () => {
  it("returns the load itself at 1 rep and a finite estimate at 35 reps", () => {
    expect(estimatedOneRepMax(100, 1)).toBe(100);
    expect(brzyckiOneRepMax(100, 1)).toBe(100);
    expect(estimatedOneRepMax(100, 35)).toBe(216.67);
    expect(brzyckiOneRepMax(100, 35)).toBe(1800);
  });

  it("returns 0 at empty, negative, 37-rep Brzycki, and non-finite inputs", () => {
    expect(estimatedOneRepMax(100, 0)).toBe(0);
    expect(brzyckiOneRepMax(100, 0)).toBe(0);
    expect(estimatedOneRepMax(100, -1)).toBe(0);
    expect(brzyckiOneRepMax(100, 37)).toBe(0);
    expect(brzyckiOneRepMax(100, 48)).toBe(0);
    expect(estimatedOneRepMax(Number.NaN, 5)).toBe(0);
    expect(brzyckiOneRepMax(100, Number.POSITIVE_INFINITY)).toBe(0);
    expect(Number.isFinite(estimatedOneRepMax(0.5, 35))).toBe(true);
  });
});

describe("7-day bodyweight EMA and true TDEE", () => {
  it("skips missing weigh-in days and damps a 3 kg spike to one alpha step", () => {
    const alpha = emaAlpha(7);
    expect(alpha).toBe(0.25);

    const points = bodyweightEma([
      { measuredOn: "2026-12-01", bodyweight: 80 },
      { measuredOn: "2026-12-04", bodyweight: null },
      { measuredOn: "2026-12-13", bodyweight: 83 },
    ]);

    expect(points.map((point) => point.measuredOn)).toEqual(["2026-12-01", "2026-12-13"]);
    expect(points[0]?.ema).toBe(80);
    expect(points[1]?.ema).toBe(80.75);
    expect(points[1]?.ema).not.toBe(83);
  });

  it("carries the last EMA across a gap and prices the damped spike at 7,700 kcal/kg", () => {
    const asOf = "2026-12-13";
    const tdee = computeTrueTdee({
      asOf,
      weights: [
        { measuredOn: "2026-12-01", bodyweight: 80 },
        { measuredOn: "2026-12-08", bodyweight: null },
        { measuredOn: asOf, bodyweight: 83 },
      ],
      calories: loggedDays(asOf, 14, 2500),
    });

    expect(tdee.ready).toBe(true);
    expect(tdee.emaStartKg).toBe(80);
    expect(tdee.emaEndKg).toBe(80.75);
    expect(tdee.weeklyRateKg).toBe(0.75);
    expect(tdee.dailyTissueKcal).toBe((0.75 * KCAL_PER_KG_TISSUE) / 7);
    expect(tdee.trueTdee).toBe(2500 - 825);
    expect(Number.isFinite(tdee.trueTdee)).toBe(true);
  });

  it("does not invent a TDEE when every weigh-in in the trend window is missing", () => {
    const tdee = computeTrueTdee({
      asOf: "2026-12-13",
      weights: [
        { measuredOn: "2026-12-02", bodyweight: null },
        { measuredOn: "2026-12-13", bodyweight: 83 },
      ],
      calories: loggedDays("2026-12-13", 14, 2500),
    });

    expect(tdee.ready).toBe(false);
    expect(tdee.reason).toBe("missing-weight-trend");
    expect(tdee.trueTdee).toBeNull();
    expect(tdee.weeklyRateKg).toBeNull();
  });
});

describe("unit normalization and nested dairy", () => {
  it("converts a cup of milk and a pound of the same milk into grams with the milk density", () => {
    const cup = normalizeToMetric(1, "cup", "Whole milk");
    const pound = normalizeToMetric(1, "lb", "Whole milk");
    const milliliters = normalizeToMetric(100, "ml", "Whole milk");

    expect(cup).toMatchObject({ unit: "g", usedDensity: true, densityGramsPerMl: 1.03 });
    expect(cup?.amount).toBe(round3(236.588 * 1.03));
    expect(pound).toMatchObject({ amount: 453.592, unit: "g", usedDensity: false });
    expect(milliliters?.amount).toBe(103);
    expectFinite(cup?.amount, pound?.amount, milliliters?.amount);
  });

  it("keeps hidden lactose from a custard sub-recipe on the dairy line", () => {
    const trifleServings = 2;
    const list = aggregateGroceryList([
      {
        recipeId: 2,
        name: "Trifle",
        servings: trifleServings,
        ingredients: [{ foodId: 20, name: "Sponge cake", amount: 100, unit: "g" }],
      },
      {
        recipeId: 1,
        name: "Custard",
        servings: trifleServings,
        ingredients: [{ foodId: 9, name: "Whole milk", amount: 1, unit: "cup" }],
      },
    ]);

    const milk = list.find((item) => item.name === "Whole milk");
    const sponge = list.find((item) => item.name === "Sponge cake");
    expect(milk).toMatchObject({
      aisle: "Dairy",
      unit: "g",
      required: round1(trifleServings * 236.588 * 1.03),
    });
    expect(sponge).toMatchObject({ aisle: "Dry Goods", unit: "g", required: 200 });
    expect(list.some((item) => !Number.isFinite(item.required) || !Number.isFinite(item.toBuy))).toBe(false);
  });

  it("merges an imperial pantry pound with a metric milk requirement", () => {
    const list = aggregateGroceryList(
      [
        {
          recipeId: 1,
          name: "Custard",
          servings: 1,
          ingredients: [{ foodId: 9, name: "Whole milk", amount: 500, unit: "ml" }],
        },
      ],
      [{ foodId: 9, amount: 1, unit: "lb" }],
    );
    const milk = list.find((item) => item.foodId === 9);
    const required = round1(500 * 1.03);
    const pantry = round1(453.592);
    expect(milk?.required).toBe(required);
    expect(milk?.inPantry).toBe(pantry);
    expect(milk?.toBuy).toBe(round1(required - pantry));
  });

  it("drops empty and unknown measures instead of emitting NaN", () => {
    expect(normalizeToMetric(0, "g", "Chia seeds")).toMatchObject({ amount: 0, unit: "g" });
    expect(normalizeToMetric(-1, "cup", "Whole milk")).toBeNull();
    expect(normalizeToMetric(Number.NaN, "lb", "Oats")).toBeNull();
    expect(normalizeToMetric(1, "stone", "Oats")).toBeNull();
    const chia = normalizeToMetric(0, "g", "Chia seeds");
    expect(Number.isFinite(chia?.amount)).toBe(true);
  });
});

function loggedDays(end: string, days: number, calories: number) {
  const [year, month, day] = end.split("-").map(Number);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1));
    date.setUTCDate(date.getUTCDate() - index);
    return { eatenOn: date.toISOString().slice(0, 10), calories };
  });
}

function expectFinite(...values: Array<number | null | undefined>) {
  for (const value of values) {
    expect(value).not.toBeNull();
    expect(Number.isFinite(value)).toBe(true);
  }
}

function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function round3(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}
