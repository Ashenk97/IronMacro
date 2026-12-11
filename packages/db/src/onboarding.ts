export const SEDENTARY_ACTIVITY = 1.2;

export const ONBOARDING_GOALS = [
  { id: "cut", label: "Cut", detail: "20% below maintenance" },
  { id: "maintain", label: "Maintain", detail: "Hold your current weight" },
  { id: "bulk", label: "Bulk", detail: "10% above maintenance" },
] as const;

/** Intake as a fraction of maintenance. Cut 20% under, bulk 10% over. */
export const ONBOARDING_CALORIE_FACTOR = { cut: 0.8, maintain: 1, bulk: 1.1 } as const;
const PROTEIN_G_PER_KG_LEAN = { cut: 2.6, maintain: 2.2, bulk: 2 } as const;
const FAT_G_PER_KG = { cut: 0.8, maintain: 0.9, bulk: 1 } as const;

export type BiologicalSex = "male" | "female";
export type NutritionGoal = (typeof ONBOARDING_GOALS)[number]["id"];

export interface OnboardingInput {
  ageYears: number;
  sex: BiologicalSex;
  weightKg: number;
  heightCm: number;
  bodyFatPercent: number;
  goal: NutritionGoal;
}

export interface OnboardingPlan extends OnboardingInput {
  bmr: number;
  maintenanceCalories: number;
  targetCalories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface ProfileOnboardingWrite {
  sex: BiologicalSex;
  height_cm: number;
  body_weight_kg: number;
  preferences: Record<string, unknown>;
}

/**
 * Mifflin-St Jeor basal metabolic rate, in kilocalories per day.
 * Male constant is +5. Female constant is -161.
 */
export function mifflinStJeorBmr(input: Pick<OnboardingInput, "sex" | "ageYears" | "weightKg" | "heightCm">): number {
  const sexConstant = input.sex === "male" ? 5 : -161;
  return 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.ageYears + sexConstant;
}

/** Basal rate times a sedentary day. The wizard does not ask for activity. */
export function maintenanceCalories(bmr: number): number {
  return bmr * SEDENTARY_ACTIVITY;
}

export function planOnboarding(input: OnboardingInput): OnboardingPlan {
  const bmr = mifflinStJeorBmr(input);
  const maintenance = Math.round(maintenanceCalories(bmr));
  const targetCalories = Math.round(maintenance * ONBOARDING_CALORIE_FACTOR[input.goal]);
  const leanKg = input.weightKg * (1 - input.bodyFatPercent / 100);
  const protein = Math.round(leanKg * PROTEIN_G_PER_KG_LEAN[input.goal]);
  const fat = Math.round(input.weightKg * FAT_G_PER_KG[input.goal]);
  const carbCalories = targetCalories - protein * 4 - fat * 9;
  const carbs = Math.max(0, Math.round(carbCalories / 4));
  return {
    ...input,
    bmr: Math.round(bmr),
    maintenanceCalories: maintenance,
    targetCalories,
    protein,
    carbs,
    fat,
  };
}

export function onboardingFieldError(
  field: keyof OnboardingInput,
  raw: unknown,
): string | null {
  if (field === "sex") {
    return raw === "male" || raw === "female" ? null : "Choose a gender.";
  }
  if (field === "goal") {
    return raw === "cut" || raw === "maintain" || raw === "bulk" ? null : "Choose a goal.";
  }
  const value = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(value)) return requiredMessage(field);
  if (field === "ageYears") {
    return Number.isInteger(value) && value >= 18 && value <= 80 ? null : "Enter an age from 18 to 80.";
  }
  if (field === "weightKg") {
    return value >= 30 && value <= 300 ? null : "Enter a weight from 30 to 300 kg.";
  }
  if (field === "heightCm") {
    return value >= 120 && value <= 250 ? null : "Enter a height from 120 to 250 cm.";
  }
  return value >= 3 && value <= 60 ? null : "Enter a body fat percentage from 3 to 60.";
}

export function readOnboarding(input: OnboardingInput): { value: OnboardingInput } | { error: string } {
  const fields = ["ageYears", "sex", "weightKg", "heightCm", "bodyFatPercent", "goal"] as const;
  for (const field of fields) {
    const error = onboardingFieldError(field, input[field]);
    if (error) return { error };
  }
  return {
    value: {
      ageYears: input.ageYears,
      sex: input.sex,
      weightKg: roundTo(input.weightKg, 2),
      heightCm: roundTo(input.heightCm, 1),
      bodyFatPercent: roundTo(input.bodyFatPercent, 1),
      goal: input.goal,
    },
  };
}

export function onboardingProfileWrite(
  existingPreferences: unknown,
  input: OnboardingInput,
): { value: ProfileOnboardingWrite } | { error: string } {
  const parsed = readOnboarding(input);
  if ("error" in parsed) return parsed;
  const plan = planOnboarding(parsed.value);
  const preferences = preferenceObject(existingPreferences);
  preferences.onboarding = plan;
  return {
    value: {
      sex: plan.sex,
      height_cm: plan.heightCm,
      body_weight_kg: plan.weightKg,
      preferences,
    },
  };
}

function requiredMessage(field: keyof OnboardingInput): string {
  if (field === "ageYears") return "Enter your age.";
  if (field === "weightKg") return "Enter your weight.";
  if (field === "heightCm") return "Enter your height.";
  return "Enter your estimated body fat.";
}

function preferenceObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}

function roundTo(value: number, places: number): number {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
}
