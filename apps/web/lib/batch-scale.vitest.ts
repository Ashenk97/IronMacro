import { describe, expect, it } from "vitest";

import {
  amountFromBatchTotal,
  batchColumns,
  clampJars,
  scaleBatch,
  type ScalableFood,
  type ServingRatio,
} from "./batch-scale.ts";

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

const chia: ScalableFood = {
  id: 4,
  name: "Chia seeds",
  brand: null,
  servingSize: 100,
  servingUnit: "g",
  calories: 486,
  protein: 16.5,
  carbs: 42.1,
  fat: 30.7,
  fiber: 34.4,
};

describe("batch prep reverse scaling", () => {
  it("scales 1 through 30 jars and keeps macros within 0.05 g", () => {
    const line: ServingRatio = { food: oats, amount: 40, unit: "g" };

    for (let jars = 1; jars <= 30; jars += 1) {
      const scaled = scaleBatch([line], jars);
      const count = clampJars(jars);
      expect(scaled.jars).toBe(count);
      expect(count).toBe(Math.min(5, jars));
      const item = scaled.items[0];
      expect(item?.total).toBeCloseTo((item?.perJar ?? 0) * count, 5);
      expectConserved(scaled.batch.protein, scaled.perJar.protein, count);
      expectConserved(scaled.batch.carbs, scaled.perJar.carbs, count);
      expectConserved(scaled.batch.fat, scaled.perJar.fat, count);
      expectFiniteTree(scaled);
    }
  });

  it("rebuilds one serving from 333.33 ml of milk and from 0 g of chia", () => {
    const milkAmount = amountFromBatchTotal({ food: milk, unit: "g" }, 333.33, 5);
    expect(milkAmount).not.toBeNull();
    const milkBatch = scaleBatch([{ food: milk, unit: "g", amount: milkAmount ?? 0 }], 5);
    const milkItem = milkBatch.items[0];
    expect(milkItem?.unit).toBe("ml");
    expect(milkItem?.total).toBeCloseTo(333.33, 1);
    const milkColumns = batchColumns(milkItem!, milkBatch.jars);
    expectConserved(milkColumns.batch.protein, milkColumns.perJar.protein, milkBatch.jars);
    expectConserved(milkColumns.batch.carbs, milkColumns.perJar.carbs, milkBatch.jars);
    expectConserved(milkColumns.batch.fat, milkColumns.perJar.fat, milkBatch.jars);
    expect(milkColumns.serving.protein).toBe(milkColumns.perJar.protein);

    const chiaAmount = amountFromBatchTotal({ food: chia, unit: "g" }, 0, 5);
    expect(chiaAmount).toBe(0);
    const chiaBatch = scaleBatch([{ food: chia, unit: "g", amount: 0 }], 5);
    expect(chiaBatch.items[0]).toMatchObject({ perJar: 0, total: 0, protein: 0, carbs: 0, fat: 0 });
    expect(chiaBatch.batch.protein).toBe(0);
    expectFiniteTree(milkBatch);
    expectFiniteTree(chiaBatch);
  });

  it("stays finite when the container count is 0", () => {
    expect(clampJars(0)).toBe(1);
    const amount = amountFromBatchTotal({ food: milk, unit: "g" }, 333.33, 0);
    expect(amount).not.toBeNull();
    expect(Number.isFinite(amount)).toBe(true);

    const scaled = scaleBatch(
      [
        { food: oats, amount: 40, unit: "g" },
        { food: milk, amount: 100, unit: "g" },
        { food: chia, amount: 0, unit: "g" },
      ],
      0,
    );
    expect(scaled.jars).toBe(1);
    expectFiniteTree(scaled);
    const serialized = JSON.stringify(scaled);
    expect(serialized).not.toContain("NaN");
    expect(serialized).not.toContain("Infinity");
  });
});

function expectConserved(batch: number, perJar: number, jars: number) {
  expect(Math.abs(batch - perJar * jars)).toBeLessThanOrEqual(0.05);
}

function expectFiniteTree(value: unknown) {
  if (typeof value === "number") {
    expect(Number.isFinite(value)).toBe(true);
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) expectFiniteTree(entry);
    return;
  }
  if (value && typeof value === "object") {
    for (const entry of Object.values(value)) expectFiniteTree(entry);
  }
}
