"use client";

import { brand } from "@ironmacro/config";
import { useSandbox } from "@ironmacro/db";
import { useEffect, useRef, useState } from "react";

import { BatchPrepCalculator } from "@/components/batch-prep-calculator";
import { EmptyStateCard, EmptyStateIllustration } from "@/components/empty-state";
import { MasterSearch, mealResultLabel } from "@/components/master-search";
import { Measure, MeasureRow } from "@/components/measure";
import { PressScale } from "@/components/press-scale";
import { Button } from "@/components/ui/button";
import {
  addMealLog,
  loadDay,
  removeMealLog,
  searchFoods,
  type FoodChoice,
} from "@/lib/nutrition-db";
import {
  formatAmount,
  formatDay,
  isMealSlot,
  localDateISO,
  MEAL_SLOTS,
  scaleNutrient,
  sumMeals,
  SUPPLEMENT_STACK,
  type MealEntry,
  type MealSlot,
  type StackSlug,
} from "@/lib/nutrition";
import { useSupplementStack } from "@/lib/supplement-stack-store";
import { TourHelpButton } from "@/components/tour/tour-help-button";

export function NutritionDashboard() {
  const [day, setDay] = useState(() => localDateISO());
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [loadedDay, setLoadedDay] = useState<string | null>(null);
  const [mealSeed, setMealSeed] = useState<{ slot: MealSlot; query: string; token: number } | null>(
    null,
  );
  const mealsRef = useRef(meals);
  const taken = useSupplementStack((state) => state.taken);
  const stackReady = useSupplementStack((state) => state.ready);
  const stackNotice = useSupplementStack((state) => state.notice);
  const draftDefaults = useSupplementStack((state) => state.draftDefaults);
  const stackSaving = useSupplementStack((state) => state.saving);
  const stackConfigured = useSupplementStack((state) => state.configured);
  const stackSignedIn = useSupplementStack((state) => state.signedIn);
  const sandbox = useSandbox((state) => state.isSandboxMode);
  const ready = loadedDay === day;

  useEffect(() => {
    void useSupplementStack.getState().hydrate(day);
  }, [day, sandbox]);

  useEffect(() => {
    let cancelled = false;
    void loadDay(day).then((snapshot) => {
      if (cancelled) return;
      mealsRef.current = snapshot.meals;
      setMeals(snapshot.meals);
      setConfigured(snapshot.configured);
      setSignedIn(snapshot.signedIn);
      setNotice(snapshot.notice);
      setLoadedDay(day);
    });
    return () => {
      cancelled = true;
    };
  }, [day, sandbox]);

  function toggleSupplement(slug: string) {
    if (!day || !ready || !stackReady) return;
    void useSupplementStack.getState().toggleTaken(slug);
  }

  function addMeal(meal: MealEntry) {
    mealsRef.current = [...mealsRef.current, meal];
    setMeals(mealsRef.current);
  }

  function replaceMeal(tempId: number, meal: MealEntry) {
    mealsRef.current = mealsRef.current.map((entry) => (entry.id === tempId ? meal : entry));
    setMeals(mealsRef.current);
  }

  function removeMeal(id: number) {
    mealsRef.current = mealsRef.current.filter((entry) => entry.id !== id);
    setMeals(mealsRef.current);
  }

  const totals = sumMeals(meals);
  const takenCount = SUPPLEMENT_STACK.filter((item) => taken[item.slug]).length;
  const draft = new Set<string>(draftDefaults);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="text-meta text-muted-foreground">{brand.name}</p>
          <h1 className="text-page-title">Meal prep</h1>
          <p className="flex flex-wrap items-baseline gap-3 text-muted-foreground">
            <span>{day ? formatDay(day) : "Today"}</span>
            <Measure value={formatAmount(totals.calories)} unit="kcal logged" size="sm" />
          </p>
        </div>
        <div className="flex items-start gap-3">
          <TourHelpButton tourId="tour_batch_prep_reverse" />
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Day</span>
          <input
            type="date"
            value={day ?? ""}
            onChange={(event) => setDay(event.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-3"
          />
        </label>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MacroStat label="Calories" value={formatAmount(totals.calories)} unit="kcal" />
        <MacroStat label="Protein" value={formatAmount(totals.protein)} unit="g" />
        <MacroStat label="Carbs" value={formatAmount(totals.carbs)} unit="g" />
        <MacroStat label="Fat" value={formatAmount(totals.fat)} unit="g" />
      </section>

      {notice ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm">
          {notice}
        </p>
      ) : null}
      {stackNotice ? (
        <p role="status" className="text-sm text-muted-foreground">
          {stackNotice}
        </p>
      ) : null}

      {!configured ? (
        <p className="text-sm text-muted-foreground">
          Supabase is not configured, so this day cannot be saved yet.
        </p>
      ) : null}
      {configured && ready && !signedIn ? (
        <p className="text-sm text-muted-foreground">Sign in to save meals and the stack for this day.</p>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <section className="flex flex-col gap-4">
          <h2 className="text-section-title">Meals</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {MEAL_SLOTS.map((slot) => (
              <MealSlotCard
                key={slot}
                slot={slot}
                meals={meals.filter((meal) => meal.mealSlot === slot)}
                onRequestLog={(name) =>
                  setMealSeed({ slot, query: name, token: Date.now() })
                }
                onRemove={(id) => {
                  if (!day) return;
                  const previous = mealsRef.current;
                  removeMeal(id);
                  setNotice(null);
                  void removeMealLog(id).catch((error: unknown) => {
                    mealsRef.current = previous;
                    setMeals(previous);
                    setNotice(error instanceof Error ? error.message : "Could not remove that meal.");
                  });
                }}
              />
            ))}
          </div>
          <MealForm
            key={mealSeed ? `seed-${mealSeed.token}` : "meal-form"}
            disabled={!day || !ready}
            seed={mealSeed}
            onAdd={async (draft) => {
              if (!day) return;
              const tempId = -Date.now();
              const optimistic: MealEntry = {
                id: tempId,
                mealSlot: draft.mealSlot,
                name: draft.food.name,
                servings: draft.servings,
                calories: scaleNutrient(draft.food.calories, draft.servings),
                protein: scaleNutrient(draft.food.protein, draft.servings),
                carbs: scaleNutrient(draft.food.carbs, draft.servings),
                fat: scaleNutrient(draft.food.fat, draft.servings),
              };
              addMeal(optimistic);
              setNotice(null);
              try {
                const saved = await addMealLog({ day, ...draft });
                replaceMeal(tempId, saved);
              } catch (error) {
                removeMeal(tempId);
                setNotice(error instanceof Error ? error.message : "Could not log that meal.");
              }
            }}
          />
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-section-title">Supplement stack</h2>
            <p className="text-sm text-muted-foreground">
              {takenCount} of {SUPPLEMENT_STACK.length}
            </p>
          </div>
          {takenCount === 0 ? (
            <EmptyStateIllustration scene="empty-supplements" className="max-w-[180px] py-2" />
          ) : null}
          <ul className="flex flex-col gap-2">
            {SUPPLEMENT_STACK.map((item) => {
              const checked = taken[item.slug] === true;
              return (
                <li key={item.slug}>
                  <PressScale>
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 ${
                      checked ? "border-foreground bg-muted" : "border-border bg-card"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!ready || !stackReady || !day}
                      onChange={() => toggleSupplement(item.slug)}
                      className="size-5 accent-foreground"
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{item.name}</span>
                      <span className="text-sm text-muted-foreground">{item.detail}</span>
                    </span>
                  </label>
                  </PressScale>
                </li>
              );
            })}
          </ul>
          <DefaultStackEditor
            draft={draft}
            disabled={!stackReady || stackSaving || !stackConfigured || !stackSignedIn}
            onToggle={(slug) => useSupplementStack.getState().toggleDraft(slug)}
            onSave={() => void useSupplementStack.getState().saveDraft()}
          />
        </section>
      </div>
      <BatchPrepCalculator />
    </main>
  );
}

function DefaultStackEditor({
  draft,
  disabled,
  onToggle,
  onSave,
}: {
  draft: ReadonlySet<string>;
  disabled: boolean;
  onToggle: (slug: StackSlug) => void;
  onSave: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">Default daily stack</h3>
        <p className="text-sm text-muted-foreground">
          Saved supplements are added, unchecked, at local midnight and whenever today is opened.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {SUPPLEMENT_STACK.map((item) => {
          const included = draft.has(item.slug);
          return (
            <button
              key={item.slug}
              type="button"
              aria-pressed={included}
              onClick={() => onToggle(item.slug)}
              className={`rounded-full border px-3 py-1 text-sm ${
                included ? "border-foreground bg-foreground text-background" : "border-border bg-background"
              }`}
            >
              {item.name}
            </button>
          );
        })}
      </div>
      <Button type="button" variant="outline" className="self-start" disabled={disabled} onClick={onSave}>
        Save default stack
      </Button>
    </div>
  );
}

function MacroStat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <PressScale>
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-unit text-muted-foreground">{label}</p>
      <p className="mt-1">
        <Measure value={value} unit={unit} size="lg" />
      </p>
    </div>
    </PressScale>
  );
}

function MealSlotCard({
  slot,
  meals,
  onRemove,
  onRequestLog,
}: {
  slot: MealSlot;
  meals: MealEntry[];
  onRemove: (id: number) => void;
  onRequestLog: (name: string) => void;
}) {
  const title = slot.charAt(0).toUpperCase() + slot.slice(1);
  return (
    <PressScale>
    <article className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
      <h3 className="font-medium">{title}</h3>
      {meals.length === 0 ? (
        <EmptyStateCard
          scene="empty-prep"
          headline="Nothing logged"
          description={`Add a food name to start logging ${slot}.`}
          actionLabel="+ Add first food"
          entryLabel="Food"
          entryPlaceholder="Greek yogurt"
          onSubmit={onRequestLog}
          className="py-4"
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {meals.map((meal) => (
            <li key={meal.id}>
              <PressScale className="flex items-start justify-between gap-3 text-sm">
              <span>
                <span className="font-medium">{meal.name}</span>
                <span className="mt-1 block">
                  <MeasureRow
                    size="sm"
                    items={[
                      { value: formatAmount(meal.servings), unit: "servings" },
                      { value: formatAmount(meal.calories), unit: "kcal" },
                    ]}
                  />
                </span>
              </span>
              <Button variant="ghost" size="xs" onClick={() => onRemove(meal.id)}>
                Remove
              </Button>
              </PressScale>
            </li>
          ))}
        </ul>
      )}
    </article>
    </PressScale>
  );
}

function MealForm({
  disabled,
  seed,
  onAdd,
}: {
  disabled: boolean;
  seed: { slot: MealSlot; query: string; token: number } | null;
  onAdd: (draft: { mealSlot: MealSlot; food: FoodChoice; servings: number }) => Promise<void>;
}) {
  const [slot, setSlot] = useState<MealSlot>(() => seed?.slot ?? "breakfast");
  const [query, setQuery] = useState(() => seed?.query ?? "");
  const [food, setFood] = useState<FoodChoice | null>(null);
  const [servings, setServings] = useState("1");

  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const amount = Number(servings);
        if (!food || !Number.isFinite(amount) || amount <= 0 || amount > 100) return;
        const chosen = food;
        setFood(null);
        setQuery("");
        setServings("1");
        void onAdd({ mealSlot: slot, food: chosen, servings: amount });
      }}
    >
      <h3 className="font-medium">Log a meal</h3>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr_6rem_auto]">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Slot</span>
          <select
            value={slot}
            onChange={(event) => {
              if (isMealSlot(event.target.value)) setSlot(event.target.value);
            }}
            className="h-9 rounded-lg border border-input bg-background px-2"
          >
            {MEAL_SLOTS.map((mealSlot) => (
              <option key={mealSlot} value={mealSlot}>
                {mealSlot.charAt(0).toUpperCase() + mealSlot.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <MasterSearch
          label="Food"
          placeholder="Search foods"
          value={food?.name ?? query}
          onValueChange={(next) => {
            setFood(null);
            setQuery(next);
          }}
          suspend={food !== null}
          search={searchFoods}
          itemLabel={mealResultLabel}
          onSelect={(result) => {
            setFood(result);
            setQuery("");
          }}
        />
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Servings</span>
          <input
            value={servings}
            onChange={(event) => setServings(event.target.value)}
            inputMode="decimal"
            className="h-9 rounded-lg border border-input bg-background px-3"
          />
        </label>
        <div className="flex items-end">
          <Button type="submit" disabled={disabled || !food}>
            Add
          </Button>
        </div>
      </div>
    </form>
  );
}
