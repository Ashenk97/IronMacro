import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { amountFromBatchTotal, batchColumns, clampJars, scaleBatch, type ScalableFood, type ServingRatio } from "./batch-scale.ts";

const oats: ScalableFood = {
  id: 1,
  name: "Rolled oats",
  brand: null,
  servingSize: 100,
  servingUnit: "g",
  calories: 389,
  protein: 13.2,
  carbs: 66.3,
  fat: 6.9,
  fiber: 10.6,
};

const milk: ScalableFood = {
  id: 2,
  name: "Whole milk",
  brand: null,
  servingSize: 100,
  servingUnit: "g",
  calories: 61,
  protein: 3.2,
  carbs: 4.8,
  fat: 3.3,
  fiber: 0,
};

const yogurt: ScalableFood = {
  id: 3,
  name: "Greek yogurt",
  brand: null,
  servingSize: 100,
  servingUnit: "g",
  calories: 97,
  protein: 9,
  carbs: 3.6,
  fat: 5,
  fiber: 0,
};

describe("scaleBatch", () => {
  it("multiplies a gram ingredient into the shopping total and the batch macros", () => {
    const scaled = scaleBatch([{ food: oats, amount: 40, unit: "g" }], 5);

    assert.equal(scaled.jars, 5);
    assert.equal(scaled.items[0]?.unit, "g");
    assert.equal(scaled.items[0]?.perJar, 40);
    assert.equal(scaled.items[0]?.total, 200);
    assert.equal(scaled.items[0]?.calories, 778);
    assert.equal(scaled.items[0]?.protein, 26.4);
    assert.equal(scaled.items[0]?.carbs, 132.6);
    assert.equal(scaled.items[0]?.fat, 13.8);
    assert.equal(scaled.items[0]?.fiber, 21.2);
    assert.equal(scaled.perJar.calories, 155.6);
  });

  it("converts a per-gram milk row into milliliters for the shopping list", () => {
    const scaled = scaleBatch([{ food: milk, amount: 200, unit: "ml" }], 5);
    const item = scaled.items[0];

    assert.equal(item?.unit, "ml");
    assert.equal(item?.perJar, 200);
    assert.equal(item?.total, 1000);
    // 200 ml * 1.03 g/ml = 206 g, which is 2.06 servings of the 100 g catalog row.
    assert.equal(item?.calories, 628.3);
    assert.equal(item?.protein, 32.96);
    assert.equal(item?.carbs, 49.44);
    assert.equal(item?.fat, 33.99);
  });

  it("turns grams of milk into the milliliter equivalent", () => {
    const scaled = scaleBatch([{ food: milk, amount: 206, unit: "g" }], 1);

    assert.equal(scaled.items[0]?.unit, "ml");
    assert.equal(scaled.items[0]?.total, 200);
    assert.equal(scaled.items[0]?.calories, 125.66);
  });

  it("adds yogurt grams and oat grams on one list", () => {
    const lines: ServingRatio[] = [
      { food: yogurt, amount: 150, unit: "g" },
      { food: oats, amount: 40, unit: "g" },
    ];
    const scaled = scaleBatch(lines, 4);

    assert.deepEqual(
      scaled.items.map((item) => [item.name, item.total, item.unit]),
      [
        ["Greek yogurt", 600, "g"],
        ["Rolled oats", 160, "g"],
      ],
    );
    assert.equal(scaled.batch.calories, round(97 * 1.5 * 4 + 389 * 0.4 * 4));
    assert.equal(scaled.totalsComplete, true);
  });

  it("clamps the multiplier to 5 jars", () => {
    assert.equal(clampJars(0), 1);
    assert.equal(clampJars(5.4), 5);
    assert.equal(scaleBatch([{ food: oats, amount: 10, unit: "g" }], 9).jars, 5);
    assert.equal(scaleBatch([{ food: oats, amount: 10, unit: "g" }], 9).items[0]?.total, 50);
  });

  it("leaves macros empty when the catalog serving cannot be converted", () => {
    const cup: ScalableFood = { ...oats, id: 9, servingUnit: "cup", servingSize: 1 };
    const scaled = scaleBatch([{ food: cup, amount: 2, unit: "g" }], 2);

    assert.equal(scaled.items[0]?.calories, null);
    assert.equal(scaled.totalsComplete, false);
    assert.equal(scaled.batch.calories, 0);
  });

  it("rebuilds one serving and each jar when the batch total changes", () => {
    assert.equal(amountFromBatchTotal({ food: oats, unit: "g" }, 500, 5), 100);
    assert.equal(amountFromBatchTotal({ food: oats, unit: "g" }, -1, 5), null);

    const milkAmount = amountFromBatchTotal({ food: milk, unit: "g" }, 500, 5);
    assert.equal(milkAmount, 103);
    const scaled = scaleBatch([{ food: milk, unit: "g", amount: milkAmount ?? 0 }], 5);
    const item = scaled.items[0];
    assert.equal(item?.unit, "ml");
    assert.equal(item?.total, 500);
    assert.equal(item?.perJar, 100);

    const columns = batchColumns(item!, scaled.jars);
    assert.equal(columns.serving.amount, 100);
    assert.equal(columns.batch.amount, 500);
    assert.equal(columns.perJar.amount, 100);
    assert.equal(columns.serving.calories, round(item!.calories! / 5));
    assert.equal(columns.batch.calories, item?.calories);
    assert.equal(columns.perJar.calories, columns.serving.calories);
    assert.equal(clampJars(9), 5);
  });
});

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
