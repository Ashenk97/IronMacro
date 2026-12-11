"use client";

import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { notifyDashboardRefresh } from "@/lib/dashboard-refresh";
import { searchExercises, type ExerciseChoice } from "@/lib/exercise-search";
import { PREP_SEARCHES } from "@/lib/batch-scale";
import { MASTER_SEARCH_DEBOUNCE_MS } from "@/lib/master-search";
import { localDateISO, SUPPLEMENT_STACK } from "@/lib/nutrition";
import { addMealLog, loadDay, removeMealLog, searchFoods, type FoodChoice } from "@/lib/nutrition-db";
import { useSupplementStack } from "@/lib/supplement-stack-store";
import { persistWorkoutSet } from "@/lib/workout-persist";
import { cn } from "cn";

type QuickTab = "set" | "meal" | "supps";

const TABS: { id: QuickTab; label: string }[] = [
  { id: "set", label: "Set" },
  { id: "meal", label: "Meal" },
  { id: "supps", label: "Supps" },
];

interface PrepJar {
  key: string;
  label: string;
  food: FoodChoice | null;
  mealId: number | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function QuickLogDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [tab, setTab] = useState<QuickTab>("set");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader className="pr-12">
          <SheetTitle>Quick log</SheetTitle>
          <SheetDescription className="sr-only">
            Log a set, check off a prepped meal jar, or toggle today’s supplements.
          </SheetDescription>
          <div role="tablist" aria-label="Quick log" className="flex gap-4 border-b border-zinc-900">
            {TABS.map((item) => {
              const selected = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "border-b px-0.5 pb-2 font-mono text-[11px] tracking-[0.16em] uppercase",
                    selected ? "border-zinc-100 text-zinc-100" : "border-transparent text-zinc-500",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8">
          {tab === "set" ? <SetTab active={open} /> : null}
          {tab === "meal" ? <MealTab active={open} /> : null}
          {tab === "supps" ? <SuppsTab active={open} /> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function SetTab({ active }: { active: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ExerciseChoice[]>([]);
  const [exercise, setExercise] = useState<ExerciseChoice | null>(null);
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!active) return;
    document.getElementById("pwa-quick-log-exercise")?.focus();
  }, [active]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2 || exercise?.name === trimmed) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void searchExercises(trimmed).then((next) => {
        if (!cancelled) setHits(next.slice(0, 6));
      });
    }, MASTER_SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [exercise?.name, query]);

  async function logSet() {
    const name = (exercise?.name ?? query).trim();
    const weightKg = Number(weight);
    const repCount = Number(reps);
    if (!name || !Number.isFinite(weightKg) || weightKg <= 0 || !Number.isInteger(repCount) || repCount <= 0) {
      setNotice("Enter an exercise, a weight, and whole reps.");
      return;
    }
    setSaving(true);
    setNotice(null);
    const saved = await persistWorkoutSet({
      exerciseId: exercise?.id ?? 0,
      exerciseName: name,
      weightKg,
      reps: repCount,
      setKind: "working",
    });
    setSaving(false);
    if (!saved.saved) {
      setNotice(saved.notice ?? "Could not log that set.");
      return;
    }
    notifyDashboardRefresh({
      set: { weightKg, reps: repCount, exerciseId: exercise?.id ?? 0, exerciseName: name },
    });
    setWeight("");
    setReps("");
    setNotice(saved.badge ? `Logged · ${saved.badge}` : "Set logged.");
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void logSet();
      }}
    >
      <label className="flex flex-col gap-1.5">
        <span className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">Exercise</span>
        <Input
          id="pwa-quick-log-exercise"
          aria-label="Exercise"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setExercise(null);
          }}
          placeholder="Bench press"
          className="border-zinc-800 bg-black font-mono"
          autoComplete="off"
        />
      </label>
      {hits.length > 0 && !exercise ? (
        <ul className="flex flex-col border border-zinc-900">
          {hits.map((hit) => (
            <li key={hit.id}>
              <button
                type="button"
                onClick={() => {
                  setExercise(hit);
                  setQuery(hit.name);
                  setHits([]);
                }}
                className="w-full px-3 py-2 text-left text-sm text-zinc-300 hover:bg-zinc-950"
              >
                {hit.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">Kg</span>
          <Input
            inputMode="decimal"
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
            className="border-zinc-800 bg-black font-mono tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">Reps</span>
          <Input
            inputMode="numeric"
            value={reps}
            onChange={(event) => setReps(event.target.value)}
            className="border-zinc-800 bg-black font-mono tabular-nums"
          />
        </label>
      </div>
      <button
        type="submit"
        disabled={saving}
        className="h-9 rounded-full border border-zinc-800 font-mono text-[11px] tracking-[0.14em] text-zinc-100 uppercase disabled:opacity-50"
      >
        {saving ? "Logging…" : "Log set"}
      </button>
      {notice ? <p className="font-mono text-[11px] text-zinc-500">{notice}</p> : null}
    </form>
  );
}

function MealTab({ active }: { active: boolean }) {
  const [jars, setJars] = useState<PrepJar[]>([]);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void loadJars().then((result) => {
      if (cancelled) return;
      setJars(result.jars);
      setNotice(result.notice);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [active]);

  async function toggle(jar: PrepJar) {
    if (!jar.food || pending) return;
    const hadAny = jars.some((item) => item.mealId != null);
    setPending(jar.key);
    try {
      if (jar.mealId == null) {
        const meal = await addMealLog({
          day: localDateISO(),
          mealSlot: "lunch",
          food: jar.food,
          servings: 1,
        });
        notifyDashboardRefresh({
          meal: {
            calories: meal.calories,
            protein: meal.protein,
            carbs: meal.carbs,
            fat: meal.fat,
            addsDay: !hadAny,
          },
        });
        setJars((current) =>
          current.map((item) =>
            item.key === jar.key
              ? {
                  ...item,
                  mealId: meal.id,
                  calories: meal.calories,
                  protein: meal.protein,
                  carbs: meal.carbs,
                  fat: meal.fat,
                }
              : item,
          ),
        );
        return;
      }

      await removeMealLog(jar.mealId);
      const remainingMeals = jars.filter((item) => item.mealId != null && item.mealId !== jar.mealId).length;
      notifyDashboardRefresh({
        meal: {
          calories: -jar.calories,
          protein: -jar.protein,
          carbs: -jar.carbs,
          fat: -jar.fat,
          removesDay: remainingMeals === 0,
        },
      });
      setJars((current) =>
        current.map((item) => (item.key === jar.key ? { ...item, mealId: null } : item)),
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update that jar.");
    } finally {
      setPending(null);
    }
  }

  if (!ready) return <p className="font-mono text-[11px] text-zinc-500">Loading jars…</p>;

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col">
        {jars.map((jar) => {
          const checked = jar.mealId != null;
          return (
            <li key={jar.key}>
              <button
                type="button"
                disabled={!jar.food || pending === jar.key}
                aria-pressed={checked}
                onClick={() => void toggle(jar)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 border-b border-zinc-900 py-3 text-left",
                  checked ? "text-zinc-100" : "text-zinc-500",
                )}
              >
                <span className="text-sm">{jar.label}</span>
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase tabular-nums">
                  {checked ? "Eaten" : jar.food ? "Jar" : "Missing"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {notice ? <p className="font-mono text-[11px] text-zinc-500">{notice}</p> : null}
    </div>
  );
}

function SuppsTab({ active }: { active: boolean }) {
  const taken = useSupplementStack((state) => state.taken);
  const ready = useSupplementStack((state) => state.ready);
  const notice = useSupplementStack((state) => state.notice);

  useEffect(() => {
    if (!active) return;
    void useSupplementStack.getState().hydrate(localDateISO());
  }, [active]);

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col">
        {SUPPLEMENT_STACK.map((item) => {
          const checked = taken[item.slug] === true;
          return (
            <li key={item.slug}>
              <button
                type="button"
                disabled={!ready}
                aria-pressed={checked}
                onClick={() => void useSupplementStack.getState().toggleTaken(item.slug)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 border-b border-zinc-900 py-3 text-left text-sm",
                  checked ? "text-zinc-100" : "text-zinc-500",
                )}
              >
                <span>{item.name}</span>
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase">
                  {checked ? "Taken" : "Open"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {notice ? <p className="font-mono text-[11px] text-zinc-500">{notice}</p> : null}
    </div>
  );
}

async function loadJars(): Promise<{ jars: PrepJar[]; notice: string | null }> {
  const names = PREP_SEARCHES.slice(0, 6);
  try {
    const [snapshot, foods] = await Promise.all([
      loadDay(localDateISO()),
      Promise.all(
        names.map(async (name) => {
          const hits = await searchFoods(name);
          return hits.find((hit) => hit.name.toLowerCase().includes(name.toLowerCase())) ?? hits[0] ?? null;
        }),
      ),
    ]);
    const used = new Set<number>();
    const jars = names.map((name, index) => {
      const food = foods[index] ?? null;
      const meal = food
        ? snapshot.meals.find(
            (entry) => !used.has(entry.id) && entry.name.toLowerCase() === food.name.toLowerCase(),
          )
        : undefined;
      if (meal) used.add(meal.id);
      return {
        key: name,
        label: food?.name ?? name,
        food,
        mealId: meal?.id ?? null,
        calories: meal?.calories ?? food?.calories ?? 0,
        protein: meal?.protein ?? food?.protein ?? 0,
        carbs: meal?.carbs ?? food?.carbs ?? 0,
        fat: meal?.fat ?? food?.fat ?? 0,
      };
    });
    return {
      jars,
      notice: snapshot.signedIn ? snapshot.notice : "Sign in to check off a jar.",
    };
  } catch (error) {
    return {
      jars: names.map((name) => ({
        key: name,
        label: name,
        food: null,
        mealId: null,
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
      })),
      notice: error instanceof Error ? error.message : "Could not load prep jars.",
    };
  }
}
