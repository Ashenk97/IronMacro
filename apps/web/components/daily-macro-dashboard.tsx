"use client";

import {
  dailyMacros,
  DEFAULT_MACRO_TARGETS,
  formatMacro,
  useSandbox,
  type MacroTargets,
} from "@ironmacro/db";
import { useEffect, useState, type FormEvent } from "react";

import { EmptyStateCard } from "@/components/empty-state";
import { MacroRings } from "@/components/macro-rings";
import { PressScale } from "@/components/press-scale";
import { loadDay } from "@/lib/nutrition-db";
import { localDateISO } from "@/lib/nutrition";

interface DashboardMeal {
  id: number;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  saved: boolean;
}

export function DailyMacroDashboard() {
  const [day] = useState(() => localDateISO());
  const sandbox = useSandbox((state) => state.isSandboxMode);
  const [meals, setMeals] = useState<DashboardMeal[]>([]);
  const [consumed, setConsumed] = useState<Set<number>>(() => new Set());
  const [targets, setTargets] = useState<MacroTargets>({ ...DEFAULT_MACRO_TARGETS });
  const [notice, setNotice] = useState<string | null>(null);
  const [loadedDay, setLoadedDay] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");

  useEffect(() => {
    let cancelled = false;
    void loadDay(day).then((snapshot) => {
      if (cancelled) return;
      setMeals(
        snapshot.meals.map((meal) => ({
          id: meal.id,
          name: meal.name,
          calories: meal.calories,
          protein: meal.protein,
          carbs: meal.carbs,
          fat: meal.fat,
          saved: true,
        })),
      );
      setConsumed(new Set());
      if (!snapshot.configured) {
        setNotice("Supabase is not configured, so today's meal logs cannot be loaded.");
      } else if (!snapshot.signedIn) {
        setNotice("Sign in to load today's meal logs.");
      } else {
        setNotice(snapshot.notice);
      }
      setLoadedDay(day);
    });
    return () => {
      cancelled = true;
    };
  }, [day, sandbox]);

  const ready = loadedDay === day;

  function toggle(id: number) {
    setConsumed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function addMeal(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    const proteinG = numberOrZero(protein);
    const carbsG = numberOrZero(carbs);
    const fatG = numberOrZero(fat);
    const calorieValue = calories.trim() === "" ? proteinG * 4 + carbsG * 4 + fatG * 9 : numberOrZero(calories);
    if (!trimmed || calorieValue + proteinG + carbsG + fatG === 0) return;
    setMeals((current) => [
      ...current,
      {
        id: -Date.now(),
        name: trimmed,
        calories: calorieValue,
        protein: proteinG,
        carbs: carbsG,
        fat: fatG,
        saved: false,
      },
    ]);
    setName("");
    setCalories("");
    setProtein("");
    setCarbs("");
    setFat("");
  }

  const summary = dailyMacros(meals, consumed, targets);

  return (
    <div className="flex flex-col gap-8">
      <MacroRings summary={summary} />

      <section className="grid gap-3 sm:grid-cols-4">
        <TargetField label="Calorie target" unit="kcal" value={targets.calories} onChange={(value) => setTargets({ ...targets, calories: value })} />
        <TargetField label="Protein target" unit="g" value={targets.protein} onChange={(value) => setTargets({ ...targets, protein: value })} />
        <TargetField label="Carb target" unit="g" value={targets.carbs} onChange={(value) => setTargets({ ...targets, carbs: value })} />
        <TargetField label="Fat target" unit="g" value={targets.fat} onChange={(value) => setTargets({ ...targets, fat: value })} />
      </section>

      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-section-title">Today&apos;s meals</h2>
        <p className="text-sm text-muted-foreground">
          Check a meal when you eat it. The rings count only the meals you check, and the checks stay in this visit.
        </p>
        {ready && meals.length === 0 ? (
          <EmptyStateCard
            scene="empty-prep"
            headline="No meals logged"
            description="Name a meal to start today's log. You can fill macros in the form below."
            actionLabel="+ Add first meal"
            entryLabel="Meal"
            entryPlaceholder="Chicken breast"
            onSubmit={(value) => setName(value)}
            className="py-4"
          />
        ) : null}
        <ul className="flex flex-col gap-2">
          {meals.map((meal) => {
            const checked = consumed.has(meal.id);
            return (
              <li key={meal.id}>
                <PressScale>
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 ${checked ? "border-foreground" : "border-border"}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(meal.id)}
                    aria-label={`Consume ${meal.name}`}
                    className="size-5 accent-foreground"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{meal.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {formatMacro(meal.calories)} kcal · {formatMacro(meal.protein)} g protein · {formatMacro(meal.carbs)} g carbs · {formatMacro(meal.fat)} g fat
                      {meal.saved ? "" : " · on this page only"}
                    </span>
                  </span>
                </label>
                </PressScale>
              </li>
            );
          })}
        </ul>
      </section>

      <form className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-5" onSubmit={addMeal}>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          Meal
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Chicken breast"
            aria-label="Meal name"
            className="rounded-lg border border-border bg-background px-3 py-2"
          />
        </label>
        <MacroInput label="Calories" value={calories} onChange={setCalories} />
        <MacroInput label="Protein" value={protein} onChange={setProtein} />
        <MacroInput label="Carbs" value={carbs} onChange={setCarbs} />
        <MacroInput label="Fat" value={fat} onChange={setFat} />
        <button type="submit" className="rounded-lg border border-border px-4 py-2 text-sm sm:col-span-5 sm:justify-self-start">
          Add meal
        </button>
        <p className="text-sm text-muted-foreground sm:col-span-5">
          A meal added here stays in this visit. Leave calories blank and they are estimated from 4 kcal per gram of protein and carbs and 9 kcal per gram of fat.
        </p>
      </form>
    </div>
  );
}

function TargetField({
  label,
  unit,
  value,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <span className="flex items-center gap-2">
        <input
          aria-label={label}
          inputMode="decimal"
          value={String(value)}
          onChange={(event) => onChange(numberOrZero(event.target.value))}
          className="w-full rounded-lg border border-border bg-background px-3 py-2"
        />
        <span className="text-muted-foreground">{unit}</span>
      </span>
    </label>
  );
}

function MacroInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        aria-label={label}
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-border bg-background px-3 py-2"
      />
    </label>
  );
}

function numberOrZero(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}
