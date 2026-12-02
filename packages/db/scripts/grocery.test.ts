import assert from "node:assert/strict";
import test from "node:test";

import {
  aggregateGroceryList,
  classifyGroceryAisle,
  groupGroceryByAisle,
} from "../src/grocery.ts";
import { formatMetricShopping, normalizeToMetric, parseKitchenUnit } from "../src/unit-normalize.ts";

test("parses cups, tablespoons, grams, and milliliters", () => {
  assert.equal(parseKitchenUnit("cups"), "cup");
  assert.equal(parseKitchenUnit("tablespoons"), "tbsp");
  assert.equal(parseKitchenUnit("grams"), "g");
  assert.equal(parseKitchenUnit("milliliters"), "ml");
});

test("normalizes cup of milk to grams via density", () => {
  const milk = normalizeToMetric(1, "cup", "whole milk");
  assert.ok(milk);
  assert.equal(milk.unit, "g");
  assert.ok(milk.usedDensity);
  assert.ok(Math.abs(milk.amount - 236.588 * 1.03) < 0.1);
});

test("normalizes tablespoons of oil to grams", () => {
  const oil = normalizeToMetric(2, "tbsp", "olive oil");
  assert.ok(oil);
  assert.equal(oil.unit, "g");
  assert.ok(oil.amount > 25 && oil.amount < 30);
});

test("normalizes milliliters of unknown liquid to liters", () => {
  const broth = normalizeToMetric(500, "ml", "mystery liquid");
  assert.deepEqual(broth, {
    amount: 0.5,
    unit: "l",
    usedDensity: false,
    densityGramsPerMl: null,
  });
});

test("aggregates identical master_foods ids across recipe batches", () => {
  const items = aggregateGroceryList([
    {
      recipeId: 1,
      name: "Overnight oats",
      servings: 5,
      ingredients: [
        { foodId: 10, name: "Rolled oats", amount: 0.5, unit: "cup" },
        { foodId: 11, name: "Whole milk", amount: 200, unit: "ml" },
      ],
    },
    {
      recipeId: 2,
      name: "Lunch bowls",
      servings: 6,
      ingredients: [
        { foodId: 10, name: "Rolled oats", amount: 40, unit: "g" },
        { foodId: 12, name: "Chicken breast", amount: 120, unit: "g" },
      ],
    },
  ]);

  const oats = items.find((item) => item.foodId === 10);
  const milk = items.find((item) => item.foodId === 11);
  const chicken = items.find((item) => item.foodId === 12);

  assert.ok(oats && oats.toBuy > 400);
  assert.equal(oats?.unit, "g");
  assert.ok(milk && milk.toBuy > 900);
  assert.equal(chicken?.toBuy, 720);
  assert.equal(chicken?.aisle, "Proteins");
});

test("subtracts pantry stock marked in pantry", () => {
  const items = aggregateGroceryList(
    [
      {
        recipeId: 1,
        name: "Overnight oats",
        servings: 5,
        ingredients: [{ foodId: 10, name: "Rolled oats", amount: 100, unit: "g" }],
      },
    ],
    [{ foodId: 10, amount: 200, unit: "g" }],
  );

  assert.equal(items.length, 1);
  assert.equal(items[0]?.required, 500);
  assert.equal(items[0]?.inPantry, 200);
  assert.equal(items[0]?.toBuy, 300);
  assert.equal(items[0]?.displayQuantity, formatMetricShopping(300, "g"));
});

test("groups shopping list by aisle", () => {
  assert.equal(classifyGroceryAisle("Greek yogurt"), "Dairy");
  assert.equal(classifyGroceryAisle("Spinach"), "Produce");
  assert.equal(classifyGroceryAisle("Rolled oats"), "Dry Goods");

  const groups = groupGroceryByAisle(
    aggregateGroceryList([
      {
        recipeId: 1,
        name: "Bowl",
        servings: 1,
        ingredients: [
          { foodId: 1, name: "Spinach", amount: 100, unit: "g" },
          { foodId: 2, name: "Greek yogurt", amount: 150, unit: "g" },
          { foodId: 3, name: "Rolled oats", amount: 80, unit: "g" },
          { foodId: 4, name: "Chicken breast", amount: 150, unit: "g" },
        ],
      },
    ]),
  );

  assert.deepEqual(
    groups.map((group) => group.aisle),
    ["Produce", "Dairy", "Dry Goods", "Proteins"],
  );
});
