import assert from "node:assert/strict";
import test from "node:test";

import {
  BATCH_RECIPE_NAME,
  DEFAULT_TRAINING_SPLIT,
  applyProfileSetup,
  ingredientUnit,
  isLiveSupabaseUrl,
  matchFood,
  nextPreferences,
  parseEmail,
  parseMacros,
  parseSplit,
  parseStack,
  recipeIngredients,
  type ProfileSetup,
} from "./bootstrap-my-profile.ts";

test("prompts become profile targets, a default stack, and a seven-day split", () => {
  assert.equal(parseEmail("  Lifter@Example.com "), "lifter@example.com");
  assert.throws(() => parseEmail("not-an-email"), /valid email/);
  assert.deepEqual(parseMacros({ calories: "2400", protein: "180", carbs: "220", fat: "70" }), {
    calories: 2400,
    protein: 180,
    carbs: 220,
    fat: 70,
  });
  assert.deepEqual(parseStack(""), ["multivitamin", "vitamin-d3", "magnesium", "fish-oil", "ashwagandha", "creatine"]);
  assert.deepEqual(parseStack("Creatine, Pre-workout"), ["creatine", "pre-workout"]);
  assert.throws(() => parseStack("BCAA"), /Unknown supplement/);
  assert.deepEqual(parseSplit(""), [...DEFAULT_TRAINING_SPLIT]);
  assert.deepEqual(parseSplit("Push, Pull, Legs, Upper, Lower, Arms, Rest"), [
    "Push",
    "Pull",
    "Legs",
    "Upper",
    "Lower",
    "Arms",
    "Rest",
  ]);
  assert.throws(() => parseSplit("Push, Pull"), /seven training days/);
});

test("batch-prep names resolve to catalog foods and stay inside the existing profile", () => {
  const oats = matchFood("rolled oats", [
    { id: 4, name: "Rolled oats", servingUnit: "g" },
    { id: 9, name: "Steel cut oats", servingUnit: "g" },
  ]);
  assert.equal(oats.id, 4);
  assert.equal(ingredientUnit("ml"), "ml");
  assert.throws(
    () => matchFood("oats", [
      { id: 4, name: "Rolled oats", servingUnit: "g" },
      { id: 9, name: "Steel cut oats", servingUnit: "g" },
    ]),
    /full name/,
  );
  const preferences = nextPreferences(
    { volumeLandmarks: { chest: 12 }, onboarding: { goal: "maintain" } },
    { calories: 2400, protein: 180, carbs: 220, fat: 70 },
    ["Push", "Pull", "Legs", "Push", "Pull", "Legs", "Rest"],
    ["Rolled oats"],
  );
  assert.equal((preferences.volumeLandmarks as { chest: number }).chest, 12);
  assert.equal((preferences.onboarding as { goal: string; targetCalories: number }).goal, "maintain");
  assert.equal((preferences.onboarding as { targetCalories: number }).targetCalories, 2400);
  assert.deepEqual(recipeIngredients([oats]), [{ food_id: 4, name: "Rolled oats", amount: 100, unit: "g" }]);
  assert.equal(isLiveSupabaseUrl("https://sqwvqzplupxdvfybqnbq.supabase.co"), true);
  assert.equal(isLiveSupabaseUrl("http://127.0.0.1:54321"), false);
});

test("a missing account is not created and a known account keeps its other preferences", async () => {
  const setup: ProfileSetup = {
    email: "lifter@example.com",
    macros: { calories: 2400, protein: 180, carbs: 220, fat: 70 },
    stack: ["creatine"],
    foods: [{ id: 4, name: "Rolled oats", servingUnit: "g" }],
    split: [...DEFAULT_TRAINING_SPLIT],
  };
  await assert.rejects(
    applyProfileSetup(
      {
        findUserId: async () => null,
        readPreferences: async () => ({}),
        writePreferences: async () => undefined,
        supplementsBySlug: async () => [],
        replaceDefaultStack: async () => undefined,
        ensureTodayStack: async () => undefined,
        searchFoods: async () => [],
        saveBatchRecipe: async () => undefined,
      },
      setup,
      "2026-12-11",
    ),
    /Sign up once/,
  );

  let written: Record<string, unknown> | null = null;
  let stackIds: number[] = [];
  let recipeName = "";
  await applyProfileSetup(
    {
      findUserId: async () => "user-1",
      readPreferences: async () => ({ volumeLandmarks: { chest: 12 } }),
      writePreferences: async (_userId, preferences) => {
        written = preferences;
      },
      supplementsBySlug: async () => [{ id: 7, slug: "creatine" }],
      replaceDefaultStack: async (_userId, ids) => {
        stackIds = [...ids];
      },
      ensureTodayStack: async () => undefined,
      searchFoods: async () => [],
      saveBatchRecipe: async (_userId, foods) => {
        recipeName = foods.map((food) => food.name).join(", ");
      },
    },
    setup,
    "2026-12-11",
  );
  assert.equal((written?.volumeLandmarks as { chest: number }).chest, 12);
  assert.deepEqual(stackIds, [7]);
  assert.equal(recipeName, "Rolled oats");
  assert.equal(BATCH_RECIPE_NAME, "Batch prep");
});
