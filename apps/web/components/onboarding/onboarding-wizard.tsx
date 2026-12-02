"use client";

import {
  ONBOARDING_GOALS,
  onboardingFieldError,
  onboardingProfileWrite,
  planOnboarding,
  type OnboardingInput,
  type OnboardingPlan,
} from "@ironmacro/db";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { useForm, type UseFormRegister } from "react-hook-form";

import { InvisibleInput } from "@/components/invisible-input";
import { Measure } from "@/components/measure";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";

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

export function OnboardingWizard() {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [pending, setPending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const form = useForm<OnboardingForm>({ defaultValues: EMPTY });
  const values = form.watch();
  const plan = step === 4 ? currentPlan(values) : null;

  function move(next: number) {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  }

  async function next() {
    const fields = stepFields(step);
    const valid = fields.length === 0 ? true : await form.trigger(fields);
    if (valid) move(step + 1);
  }

  async function save(values: OnboardingForm) {
    const input = toInput(values);
    if (!input) return;
    setPending(true);
    setSaveError(null);
    const error = await writeProfile(input);
    setPending(false);
    if (error) {
      setSaveError(error);
      return;
    }
    setSaved(true);
  }

  return (
    <Card className="w-full max-w-lg overflow-hidden">
      <CardHeader>
        <p className="text-sm font-medium text-muted-foreground">Step {step + 1} of {STEPS.length}</p>
        <CardTitle>{STEPS[step]}</CardTitle>
        <CardDescription>{stepDescription(step)}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-6"
          onSubmit={form.handleSubmit(async (values) => {
            if (step < 4) {
              await next();
              return;
            }
            await save(values);
          })}
        >
          <div className="overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                initial={{ x: direction * 48, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: direction * -48, opacity: 0 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="flex flex-col gap-4"
              >
                {step === 0 ? <BodyStep register={form.register} /> : null}
                {step === 1 ? <SizeStep register={form.register} /> : null}
                {step === 2 ? <FatStep register={form.register} /> : null}
                {step === 3 ? <GoalStep register={form.register} selected={form.watch("goal")} /> : null}
                {step === 4 && plan ? <PlanStep plan={plan} saved={saved} /> : null}
              </motion.div>
            </AnimatePresence>
          </div>
          <FieldError message={firstError(form.formState.errors)} />
          {saveError ? <p role="alert" className="text-sm text-destructive">{saveError}</p> : null}
          <div className="flex items-center justify-between gap-3">
            <Button type="button" variant="outline" disabled={step === 0 || pending} onClick={() => move(step - 1)}>
              Back
            </Button>
            {step < 4 ? (
              <Button type="button" onClick={() => void next()}>
                Next
              </Button>
            ) : (
              <Button type="submit" disabled={pending || saved}>
                {saved ? "Saved" : pending ? "Saving" : "Save profile"}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        Maintenance uses Mifflin-St Jeor times 1.2 for a sedentary day.
      </CardFooter>
    </Card>
  );
}

function BodyStep({ register }: { register: UseFormRegister<OnboardingForm> }) {
  return (
    <>
      <NumberField id="ageYears" label="Age" unit="years" register={register("ageYears", rule("ageYears"))} />
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Gender</legend>
        <div className="grid grid-cols-2 gap-2">
          <Choice value="male" label="Male" register={register("sex", rule("sex"))} />
          <Choice value="female" label="Female" register={register("sex", rule("sex"))} />
        </div>
      </fieldset>
    </>
  );
}

function SizeStep({ register }: { register: UseFormRegister<OnboardingForm> }) {
  return (
    <>
      <NumberField id="weightKg" label="Current weight" unit="kg" register={register("weightKg", rule("weightKg"))} />
      <NumberField id="heightCm" label="Height" unit="cm" register={register("heightCm", rule("heightCm"))} />
    </>
  );
}

function FatStep({ register }: { register: UseFormRegister<OnboardingForm> }) {
  return (
    <NumberField
      id="bodyFatPercent"
      label="Estimated body fat"
      unit="%"
      register={register("bodyFatPercent", rule("bodyFatPercent"))}
    />
  );
}

function GoalStep({
  register,
  selected,
}: {
  register: UseFormRegister<OnboardingForm>;
  selected: string;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">Primary goal</legend>
      {ONBOARDING_GOALS.map((goal) => (
        <label
          key={goal.id}
          className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-3 ${selected === goal.id ? "border-accent ring-2 ring-accent" : "border-border"}`}
        >
          <span>
            <span className="block text-sm font-medium">{goal.label}</span>
            <span className="block text-sm text-muted-foreground">{goal.detail}</span>
          </span>
          <input type="radio" value={goal.id} className="size-4" {...register("goal", rule("goal"))} />
        </label>
      ))}
    </fieldset>
  );
}

function PlanStep({ plan, saved }: { plan: OnboardingPlan; saved: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Metric label="Maintenance" value={`${plan.maintenanceCalories} kcal`} />
      <Metric label="Daily target" value={`${plan.targetCalories} kcal`} />
      <Metric label="Protein" value={`${plan.protein} g`} />
      <Metric label="Carbs" value={`${plan.carbs} g`} />
      <Metric label="Fat" value={`${plan.fat} g`} />
      {saved ? <p className="col-span-2 text-sm text-muted-foreground">Saved to your profile.</p> : null}
    </div>
  );
}

function NumberField({
  id,
  label,
  unit,
  register,
}: {
  id: string;
  label: string;
  unit: string;
  register: ReturnType<UseFormRegister<OnboardingForm>>;
}) {
  return (
    <InvisibleInput id={id} label={`${label} (${unit})`} type="number" inputMode="decimal" step="any" {...register} />
  );
}

function Choice({
  value,
  label,
  register,
}: {
  value: string;
  label: string;
  register: ReturnType<UseFormRegister<OnboardingForm>>;
}) {
  return (
    <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
      <input type="radio" value={value} {...register} />
      {label}
    </label>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  const match = /^([\d.,]+)\s*(.*)$/.exec(value.trim());
  const figure = match?.[1] ?? value;
  const unit = match?.[2]?.trim();
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-unit text-muted-foreground">{label}</p>
      <p className="mt-1">
        {unit ? (
          <Measure value={figure} unit={unit} size="md" />
        ) : (
          <span className="text-figure-md">{value}</span>
        )}
      </p>
    </div>
  );
}

function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

function rule(field: keyof OnboardingInput) {
  return {
    validate: (value: string) => onboardingFieldError(field, value) ?? true,
  };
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

async function writeProfile(input: OnboardingInput): Promise<string | null> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return "Sign in to save your profile.";
  const userId = data.user.id;
  const existing = await profileTable(supabase).from("profiles").select("preferences").eq("id", userId).maybeSingle();
  if (existing.error) return existing.error.message;
  const write = onboardingProfileWrite(existing.data?.preferences, input);
  if ("error" in write) return write.error;
  const updated = await profileTable(supabase).from("profiles").update(write.value).eq("id", userId).select("id");
  if (updated.error) return updated.error.message;
  if (updated.data && updated.data.length > 0) return null;
  const inserted = await profileTable(supabase).from("profiles").insert({ id: userId, ...write.value });
  return inserted.error?.message ?? null;
}

interface ProfileGateway {
  from(table: "profiles"): {
    select(columns: "preferences"): {
      eq(column: "id", value: string): {
        maybeSingle(): Promise<{ data: { preferences: unknown } | null; error: { message: string } | null }>;
      };
    };
    update(values: object): {
      eq(column: "id", value: string): {
        select(columns: "id"): Promise<{ data: { id: string }[] | null; error: { message: string } | null }>;
      };
    };
    insert(values: object): Promise<{ error: { message: string } | null }>;
  };
}

function profileTable(client: unknown): ProfileGateway {
  return client as ProfileGateway;
}
