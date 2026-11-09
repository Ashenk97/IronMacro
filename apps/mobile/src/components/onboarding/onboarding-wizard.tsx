import {
  ONBOARDING_GOALS,
  onboardingFieldError,
  planOnboarding,
  type OnboardingInput,
  type OnboardingPlan,
} from "@ironmacro/db";
import { useState } from "react";
import { Controller, useForm, type Control } from "react-hook-form";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { SlideInLeft, SlideInRight, SlideOutLeft, SlideOutRight } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { InvisibleField } from "@/components/invisible-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { OFFLINE_SAVED, saveOnboarding } from "@/lib/save-onboarding";

const STEPS = ["Age and gender", "Weight and height", "Body fat", "Primary goal", "Daily targets"] as const;

interface OnboardingForm {
  ageYears: string;
  sex: string;
  weightKg: string;
  heightCm: string;
  bodyFatPercent: string;
  goal: string;
}

const EMPTY: OnboardingForm = {
  ageYears: "",
  sex: "",
  weightKg: "",
  heightCm: "",
  bodyFatPercent: "",
  goal: "",
};

export function OnboardingWizard({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [pending, setPending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const form = useForm<OnboardingForm>({ defaultValues: EMPTY });
  const values = form.watch();
  const plan = step === 4 ? currentPlan(values) : null;
  const error = firstError(form.formState.errors);

  function move(next: number) {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  }

  async function next() {
    const fields = stepFields(step);
    const valid = fields.length === 0 ? true : await form.trigger(fields);
    if (valid) move(step + 1);
  }

  async function save() {
    const input = toInput(form.getValues());
    if (!input) return;
    setPending(true);
    setSaveError(null);
    const message = await saveOnboarding(input);
    setPending(false);
    if (message === OFFLINE_SAVED) {
      setSavedNote(message);
      setSaved(true);
      return;
    }
    if (message) {
      setSaveError(message);
      return;
    }
    setSavedNote(null);
    setSaved(true);
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="small" themeColor="textSecondary">
            Step {step + 1} of {STEPS.length}
          </ThemedText>
          <ThemedText type="subtitle">{STEPS[step]}</ThemedText>
          <ThemedText themeColor="textSecondary">{stepDescription(step)}</ThemedText>
          <View style={styles.stage}>
            <Animated.View
              key={step}
              entering={direction > 0 ? SlideInRight.duration(320) : SlideInLeft.duration(320)}
              exiting={direction > 0 ? SlideOutLeft.duration(220) : SlideOutRight.duration(220)}
              style={styles.step}
            >
              {step === 0 ? <BodyStep control={form.control} /> : null}
              {step === 1 ? <SizeStep control={form.control} /> : null}
              {step === 2 ? <FatStep control={form.control} /> : null}
              {step === 3 ? <GoalStep control={form.control} selected={values.goal} /> : null}
              {step === 4 && plan ? <PlanStep plan={plan} saved={saved} note={savedNote} /> : null}
            </Animated.View>
          </View>
          {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
          {saveError ? <ThemedText style={styles.error}>{saveError}</ThemedText> : null}
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={step === 0 ? "Close onboarding" : "Back"}
              onPress={() => (step === 0 ? onClose() : move(step - 1))}
              style={[styles.secondary, { backgroundColor: theme.backgroundElement }]}
            >
              <ThemedText>{step === 0 ? "Close" : "Back"}</ThemedText>
            </Pressable>
            {step < 4 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Next" onPress={() => void next()} style={styles.primary}>
                <ThemedText style={styles.primaryText}>Next</ThemedText>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save profile"
                disabled={pending || saved}
                onPress={() => void save()}
                style={[styles.primary, (pending || saved) && styles.disabled]}
              >
                <ThemedText style={styles.primaryText}>{saved ? "Saved" : pending ? "Saving" : "Save profile"}</ThemedText>
              </Pressable>
            )}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Maintenance uses Mifflin-St Jeor times 1.2 for a sedentary day.
          </ThemedText>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function BodyStep({ control }: { control: Control<OnboardingForm> }) {
  return (
    <>
      <Field control={control} name="ageYears" label="Age (years)" keyboardType="number-pad" />
      <RadioField control={control} name="sex" label="Gender" options={[{ value: "male", label: "Male" }, { value: "female", label: "Female" }]} />
    </>
  );
}

function SizeStep({ control }: { control: Control<OnboardingForm> }) {
  return (
    <>
      <Field control={control} name="weightKg" label="Current weight (kg)" keyboardType="decimal-pad" />
      <Field control={control} name="heightCm" label="Height (cm)" keyboardType="decimal-pad" />
    </>
  );
}

function FatStep({ control }: { control: Control<OnboardingForm> }) {
  return <Field control={control} name="bodyFatPercent" label="Estimated body fat (%)" keyboardType="decimal-pad" />;
}

function GoalStep({ control, selected }: { control: Control<OnboardingForm>; selected: string }) {
  return (
    <Controller
      control={control}
      name="goal"
      rules={rule("goal")}
      render={({ field }) => (
        <View style={styles.choices}>
          {ONBOARDING_GOALS.map((goal) => {
            const active = selected === goal.id;
            return (
              <Pressable
                key={goal.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={goal.label}
                onPress={() => field.onChange(goal.id)}
                style={[styles.choice, active && styles.choiceActive]}
              >
                <ThemedText type="smallBold">{goal.label}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">{goal.detail}</ThemedText>
              </Pressable>
            );
          })}
        </View>
      )}
    />
  );
}

function PlanStep({ plan, saved, note }: { plan: OnboardingPlan; saved: boolean; note: string | null }) {
  return (
    <View style={styles.metrics}>
      <Metric label="Maintenance" value={`${plan.maintenanceCalories} kcal`} />
      <Metric label="Daily target" value={`${plan.targetCalories} kcal`} />
      <Metric label="Protein" value={`${plan.protein} g`} />
      <Metric label="Carbs" value={`${plan.carbs} g`} />
      <Metric label="Fat" value={`${plan.fat} g`} />
      {saved ? <ThemedText themeColor="textSecondary">{note ?? "Saved to your profile."}</ThemedText> : null}
    </View>
  );
}

function Field({
  control,
  name,
  label,
  keyboardType,
}: {
  control: Control<OnboardingForm>;
  name: keyof OnboardingForm;
  label: string;
  keyboardType: "number-pad" | "decimal-pad";
}) {
  return (
    <Controller
      control={control}
      name={name}
      rules={rule(name as keyof OnboardingInput)}
      render={({ field }) => (
        <InvisibleField
          label={label}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          keyboardType={keyboardType}
        />
      )}
    />
  );
}

function RadioField({
  control,
  name,
  label,
  options,
}: {
  control: Control<OnboardingForm>;
  name: "sex";
  label: string;
  options: { value: string; label: string }[];
}) {
  return (
    <Controller
      control={control}
      name={name}
      rules={rule(name)}
      render={({ field }) => (
        <View style={styles.field}>
          <ThemedText type="small">{label}</ThemedText>
          <View style={styles.row}>
            {options.map((option) => {
              const active = field.value === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={option.label}
                  onPress={() => field.onChange(option.value)}
                  style={[styles.choice, styles.choiceGrow, active && styles.choiceActive]}
                >
                  <ThemedText>{option.label}</ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    />
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

function rule(field: keyof OnboardingInput) {
  return { validate: (value: string) => onboardingFieldError(field, value) ?? true };
}

function stepFields(step: number): (keyof OnboardingForm)[] {
  if (step === 0) return ["ageYears", "sex"];
  if (step === 1) return ["weightKg", "heightCm"];
  if (step === 2) return ["bodyFatPercent"];
  if (step === 3) return ["goal"];
  return [];
}

function stepDescription(step: number): string {
  if (step === 2) return "An estimate is enough. It sets protein from lean mass.";
  if (step === 4) return "Protein follows lean mass. Carbs fill the remaining calories.";
  return "These become the baseline on your profile.";
}

function firstError(errors: Partial<Record<keyof OnboardingForm, { message?: string }>>): string | null {
  for (const field of ["ageYears", "sex", "weightKg", "heightCm", "bodyFatPercent", "goal"] as const) {
    const message = errors[field]?.message;
    if (message) return message;
  }
  return null;
}

function currentPlan(values: OnboardingForm): OnboardingPlan | null {
  const input = toInput(values);
  return input ? planOnboarding(input) : null;
}

function toInput(values: OnboardingForm): OnboardingInput | null {
  if (values.sex !== "male" && values.sex !== "female") return null;
  if (values.goal !== "cut" && values.goal !== "maintain" && values.goal !== "bulk") return null;
  const input: OnboardingInput = {
    ageYears: Number(values.ageYears),
    sex: values.sex,
    weightKg: Number(values.weightKg),
    heightCm: Number(values.heightCm),
    bodyFatPercent: Number(values.bodyFatPercent),
    goal: values.goal,
  };
  const fields = ["ageYears", "weightKg", "heightCm", "bodyFatPercent"] as const;
  if (fields.some((field) => onboardingFieldError(field, input[field]))) return null;
  return input;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safe: { flex: 1 },
  content: { gap: Spacing.three, padding: Spacing.four, maxWidth: 560, width: "100%", alignSelf: "center" },
  stage: { overflow: "hidden", minHeight: 220 },
  step: { gap: Spacing.three },
  field: { gap: Spacing.one },
  choices: { gap: Spacing.two },
  row: { flexDirection: "row", gap: Spacing.two },
  choice: { borderRadius: 12, borderWidth: 1, borderColor: "#d6d3d1", padding: Spacing.three, gap: Spacing.half },
  choiceGrow: { flex: 1 },
  choiceActive: { borderColor: "#111111" },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  metric: { width: "47%", borderRadius: 12, borderWidth: 1, borderColor: "#d6d3d1", padding: Spacing.three, gap: Spacing.one },
  actions: { flexDirection: "row", gap: Spacing.two },
  primary: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#111111" },
  primaryText: { color: "#ffffff", fontWeight: "600" },
  secondary: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.6 },
  error: { color: "#b42318" },
});
