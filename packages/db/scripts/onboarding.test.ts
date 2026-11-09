import assert from "node:assert/strict";
import test from "node:test";

import {
  mifflinStJeorBmr,
  onboardingFieldError,
  onboardingProfileWrite,
  planOnboarding,
  type OnboardingInput,
} from "../src/onboarding.ts";

const male: OnboardingInput = {
  ageYears: 30,
  sex: "male",
  weightKg: 80,
  heightCm: 180,
  bodyFatPercent: 15,
  goal: "maintain",
};

test("Mifflin-St Jeor uses the male and female constants", () => {
  assert.equal(mifflinStJeorBmr(male), 1780);
  assert.equal(
    mifflinStJeorBmr({ sex: "female", ageYears: 25, weightKg: 60, heightCm: 165 }),
    1345.25,
  );
});

test("maintenance is the basal rate times 1.2 and macros follow the goal", () => {
  const plan = planOnboarding(male);
  assert.equal(plan.maintenanceCalories, 2136);
  assert.equal(plan.targetCalories, 2136);
  assert.equal(plan.protein, 150);
  assert.equal(plan.fat, 72);
  assert.equal(plan.carbs, 222);

  const cut = planOnboarding({ ...male, goal: "cut" });
  assert.equal(cut.targetCalories, 1709);
  assert.equal(cut.protein, 177);
  assert.equal(cut.fat, 64);
  assert.equal(cut.carbs, 106);

  const bulk = planOnboarding({ ...male, goal: "bulk" });
  assert.equal(bulk.targetCalories, 2350);
  assert.equal(bulk.protein, 136);
  assert.equal(bulk.fat, 80);
  assert.equal(bulk.carbs, 272);
});

test("field checks reject ages under 18 and values outside the body ranges", () => {
  assert.equal(onboardingFieldError("ageYears", 17), "Enter an age from 18 to 80.");
  assert.equal(onboardingFieldError("weightKg", 29), "Enter a weight from 30 to 300 kg.");
  assert.equal(onboardingFieldError("bodyFatPercent", 2), "Enter a body fat percentage from 3 to 60.");
  assert.equal(onboardingFieldError("goal", "recomp"), "Choose a goal.");
  assert.equal(onboardingFieldError("sex", "male"), null);
});

test("the profile write keeps existing preference keys and stores the plan", () => {
  const result = onboardingProfileWrite({ theme: "dark" }, male);
  assert.ok(!("error" in result));
  if ("error" in result) return;
  assert.equal(result.value.sex, "male");
  assert.equal(result.value.height_cm, 180);
  assert.equal(result.value.body_weight_kg, 80);
  assert.equal(result.value.preferences.theme, "dark");
  const saved = result.value.preferences.onboarding as { maintenanceCalories: number; protein: number };
  assert.equal(saved.maintenanceCalories, 2136);
  assert.equal(saved.protein, 150);
});
