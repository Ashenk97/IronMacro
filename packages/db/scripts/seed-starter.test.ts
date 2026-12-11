import assert from "node:assert/strict";
import test from "node:test";

import { partialNameMatch, starterExercises, starterFoods } from "../seed-starter.ts";

const EQUIPMENT = ["Barbell", "Dumbbell", "Cable", "Machine", "Bodyweight"];

test("starter foods are 250 raw ingredients per 100 g or 100 ml", () => {
  const foods = starterFoods();
  assert.equal(foods.length, 250);
  assert.equal(new Set(foods.map((food) => food.slug)).size, 250);
  for (const name of [
    "Rolled oats",
    "Greek yogurt",
    "Chia seeds",
    "Flax seeds",
    "Chicken breast",
    "Whole egg",
    "White rice",
    "Lentils",
    "Whey protein isolate",
    "Olive oil",
    "Peanut butter",
    "Banana",
  ]) {
    assert.ok(
      foods.some((food) => food.name === name),
      name,
    );
  }
  const chicken = foods.find((food) => food.name === "Chicken breast");
  assert.ok(chicken);
  assert.equal(chicken.calories_kcal, 120);
  assert.equal(chicken.protein_g, 22.5);
  assert.ok(partialNameMatch(chicken.name, "chick br"));
  const oats = foods.find((food) => food.name === "Rolled oats");
  assert.equal(oats?.calories_kcal, 389);
  assert.equal(oats?.protein_g, 16.89);
});

test("starter exercises cover 150 barbell, dumbbell, cable, machine, and bodyweight movements", () => {
  const exercises = starterExercises();
  assert.equal(exercises.length, 150);
  assert.equal(new Set(exercises.map((exercise) => exercise.slug)).size, 150);
  for (const equipment of EQUIPMENT) {
    assert.ok(
      exercises.some((exercise) => exercise.equipment === equipment),
      equipment,
    );
  }
  const incline = exercises.find((exercise) => exercise.name === "Incline Dumbbell Bench Press (DB)");
  assert.ok(incline);
  assert.deepEqual(incline.primary_muscles, ["chest"]);
  assert.ok(partialNameMatch(incline.name, "inc db"));
});
