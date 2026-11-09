import assert from "node:assert/strict";
import test from "node:test";

import type { ScalableFood } from "./batch-scale.ts";
import { aggregateRecipe, parsePortions, perPortion, recipeInsert, servingFraction } from "./recipe.ts";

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

const honey: ScalableFood = {
  id: 4,
  name: "Honey",
  brand: null,
  servingSize: 100,
  servingUnit: "g",
  calories: 304,
  protein: 0.3,
  carbs: 82.4,
  fat: 0,
  fiber: 0.2,
};

test("a partial gram amount is a fractional catalog serving", () => {
  assert.equal(servingFraction(oats, 40, "g"), 0.4);
  const recipe = aggregateRecipe([{ food: oats, amount: 40, unit: "g" }]);
  assert.equal(recipe.totalsComplete, true);
  assert.equal(recipe.lines[0]?.servings, 0.4);
  assert.equal(recipe.totals.calories, 155.6);
  assert.equal(recipe.totals.protein, 5.28);
  assert.equal(recipe.totals.carbs, 26.52);
  assert.equal(recipe.totals.fat, 2.76);
});

test("milliliters of a per-gram food scale through density before the serving fraction", () => {
  // 200 ml * 1.03 g/ml = 206 g = 2.06 servings of the 100 g row.
  assert.equal(servingFraction(milk, 200, "ml"), 2.06);
  assert.equal(servingFraction(honey, 10, "ml"), 0.142);
  const recipe = aggregateRecipe([
    { food: oats, amount: 40, unit: "g" },
    { food: milk, amount: 200, unit: "ml" },
    { food: yogurt, amount: 150, unit: "g" },
  ]);

  assert.equal(recipe.totalsComplete, true);
  assert.equal(recipe.lines[1]?.calories, 125.66);
  assert.equal(recipe.lines[1]?.protein, 6.59);
  assert.equal(recipe.lines[2]?.servings, 1.5);
  assert.equal(recipe.totals.calories, 426.76);
  assert.equal(recipe.totals.protein, 25.37);
  assert.equal(recipe.totals.carbs, 41.81);
  assert.equal(recipe.totals.fat, 17.06);
});

test("an unconverted unit blocks the aggregate and the insert", () => {
  const cups: ScalableFood = { ...oats, id: 9, servingUnit: "cup" };
  const recipe = aggregateRecipe([
    { food: oats, amount: 40, unit: "g" },
    { food: cups, amount: 1, unit: "g" },
  ]);

  assert.equal(recipe.totalsComplete, false);
  assert.equal(recipe.lines[1]?.servings, null);
  assert.equal(recipe.totals.calories, 155.6);
  assert.equal(recipeInsert("Overnight oats", 1, recipe), null);
  assert.equal(servingFraction(oats, 0, "g"), null);
});

test("portions split the aggregated recipe and the insert carries those totals", () => {
  const recipe = aggregateRecipe([{ food: yogurt, amount: 150, unit: "g" }]);
  assert.deepEqual(perPortion(recipe.totals, 2), {
    calories: 72.75,
    protein: 6.75,
    carbs: 2.7,
    fat: 3.75,
    fiber: 0,
  });
  assert.equal(parsePortions(0), null);

  const insert = recipeInsert("  Yogurt cup  ", 2, recipe);
  assert.equal(insert?.name, "Yogurt cup");
  assert.equal(insert?.portions, 2);
  assert.deepEqual(insert?.ingredients, [{ food_id: 3, amount: 150, unit: "g" }]);
  assert.equal(insert?.calories_kcal, 145.5);
  assert.equal(insert?.protein_g, 13.5);
  assert.equal(insert?.carbs_g, 5.4);
  assert.equal(insert?.fat_g, 7.5);
});
