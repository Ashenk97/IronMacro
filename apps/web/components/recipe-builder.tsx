"use client";

import { brand } from "@ironmacro/config";
import { useEffect, useMemo, useState } from "react";

import { EmptyStateCard } from "@/components/empty-state";
import { ingredientResultLabel, MasterSearch } from "@/components/master-search";
import { InvisibleInput } from "@/components/invisible-input";
import { Measure, MeasureRow } from "@/components/measure";
import { PressScale } from "@/components/press-scale";
import { Button } from "@/components/ui/button";
import {
  convertAmount,
  gramsPerMilliliter,
  normalizeUnit,
  preferredUnit,
  type MeasureUnit,
} from "@/lib/batch-scale";
import { formatAmount } from "@/lib/nutrition";
import { searchFoods, type FoodChoice } from "@/lib/nutrition-db";
import { loadRecipes, saveRecipe, type SavedRecipe } from "@/lib/recipe-db";
import { aggregateRecipe, parsePortions, perPortion, type RecipeIngredient } from "@/lib/recipe";

interface DraftLine {
  food: FoodChoice;
  amount: string;
  unit: MeasureUnit;
}

export function RecipeBuilder() {
  const [name, setName] = useState("");
  const [portions, setPortions] = useState("1");
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [recipes, setRecipes] = useState<SavedRecipe[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadRecipes().then((library) => {
      if (cancelled) return;
      setRecipes(library.recipes);
      setConfigured(library.configured);
      setNotice(library.notice);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const measured = useMemo(() => toIngredients(lines), [lines]);
  const aggregate = useMemo(() => aggregateRecipe(measured), [measured]);
  const portionCount = parsePortions(Number(portions));
  const eachPortion = portionCount == null ? null : perPortion(aggregate.totals, portionCount);
  const everyAmountEntered = lines.length > 0 && measured.length === lines.length;
  const canSave =
    ready &&
    !saving &&
    name.trim().length > 0 &&
    portionCount != null &&
    everyAmountEntered &&
    aggregate.totalsComplete;

  function addFood(food: FoodChoice) {
    setLines((current) => {
      if (current.some((line) => line.food.id === food.id)) return current;
      return [...current, { food, amount: "", unit: preferredUnit(food.name) }];
    });
    setQuery("");
  }

  async function onSave() {
    if (!canSave) return;
    setSaving(true);
    setNotice(null);
    try {
      const saved = await saveRecipe(name, Number(portions), aggregate);
      setRecipes((current) => [saved, ...current]);
      setName("");
      setPortions("1");
      setLines([]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save that recipe.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-col gap-2">
        <p className="text-meta text-muted-foreground">{brand.name}</p>
        <h1 className="text-page-title">Recipe builder</h1>
        <p className="max-w-2xl text-muted-foreground">
          Pick catalog foods, enter grams or milliliters, and the recipe totals the fractional
          servings into calories, protein, carbs, and fat. Saving stores that total as one recipe.
        </p>
      </header>

      {notice ? (
        <p role="alert" className="text-sm text-muted-foreground">
          {notice}
        </p>
      ) : null}

      <section className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <InvisibleInput
              label="Recipe name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
            />
            <InvisibleInput
              label="Portions"
              value={portions}
              onChange={(event) => setPortions(event.target.value)}
              inputMode="decimal"
            />
          </div>

          <MasterSearch
            label="Ingredient"
            placeholder="Search the food catalog"
            variant="line"
            value={query}
            onValueChange={setQuery}
            search={searchFoods}
            itemLabel={ingredientResultLabel}
            onSelect={addFood}
          />

          {lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">Add ingredients from the catalog.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {lines.map((line) => {
                const measuredLine = aggregate.lines.find((entry) => entry.foodId === line.food.id);
                return (
                  <li key={line.food.id} className="rounded-xl border border-border p-3">
                    <PressScale>
                    <div className="grid gap-3 sm:grid-cols-[1fr_8rem_6rem_auto] sm:items-end">
                      <div className="text-sm">
                        <p className="font-medium">{line.food.name}</p>
                        <p className="text-muted-foreground">
                          {lineDetail(measuredLine, line.amount)}
                        </p>
                      </div>
                      <InvisibleInput
                        label="Amount"
                        value={line.amount}
                        inputMode="decimal"
                        aria-label={`${line.food.name} amount`}
                        onChange={(event) => updateLine(setLines, line.food.id, { amount: event.target.value })}
                      />
                      <label className="relative pt-5 text-sm">
                        <span className="text-meta absolute top-0 left-0 text-muted-foreground">Unit</span>
                        <select
                          value={line.unit}
                          aria-label={`${line.food.name} unit`}
                          onChange={(event) => changeUnit(setLines, line, event.target.value === "ml" ? "ml" : "g")}
                          className="w-full border-0 border-b border-zinc-300 bg-transparent px-0 py-2 outline-none focus:border-accent dark:border-zinc-700"
                        >
                          <option value="g">g</option>
                          <option
                            value="ml"
                            disabled={
                              gramsPerMilliliter(line.food.name) == null &&
                              normalizeUnit(line.food.servingUnit) !== "ml"
                            }
                          >
                            ml
                          </option>
                        </select>
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setLines((current) => current.filter((entry) => entry.food.id !== line.food.id))}
                      >
                        Remove
                      </Button>
                    </div>
                    </PressScale>
                  </li>
                );
              })}
            </ul>
          )}

          <Button type="button" disabled={!canSave} onClick={() => void onSave()}>
            {saving ? "Saving…" : "Save recipe"}
          </Button>
        </div>

        <PressScale>
        <aside className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
          <h2 className="text-section-title">Recipe totals</h2>
          <MacroList
            label={portionCount === 1 ? "Whole recipe" : `${formatServings(portionCount ?? 0)} portions`}
            calories={aggregate.totals.calories}
            protein={aggregate.totals.protein}
            carbs={aggregate.totals.carbs}
            fat={aggregate.totals.fat}
          />
          {eachPortion && portionCount !== 1 ? (
            <MacroList
              label="One portion"
              calories={eachPortion.calories}
              protein={eachPortion.protein}
              carbs={eachPortion.carbs}
              fat={eachPortion.fat}
            />
          ) : null}
          {!aggregate.totalsComplete && lines.length > 0 ? (
            <p className="text-sm text-muted-foreground">
              Enter a gram or milliliter amount that matches the catalog serving before saving.
            </p>
          ) : null}
        </aside>
        </PressScale>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-section-title">Saved recipes</h2>
        {!configured ? null : recipes.length === 0 ? (
          <EmptyStateCard
            scene="empty-prep"
            headline="No recipes saved"
            description="Name a recipe to start building from catalog foods."
            actionLabel="+ Add first recipe"
            entryLabel="Recipe name"
            entryPlaceholder="Overnight oats"
            onSubmit={(value) => setName(value)}
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {recipes.map((recipe) => {
              const portion = perPortion(
                {
                  calories: recipe.calories,
                  protein: recipe.protein,
                  carbs: recipe.carbs,
                  fat: recipe.fat,
                  fiber: recipe.fiber,
                },
                recipe.portions,
              );
              return (
                <li key={recipe.id}>
                  <PressScale className="rounded-xl border border-border p-4 text-sm">
                  <p className="font-medium">{recipe.name}</p>
                  <p className="text-muted-foreground">
                    {recipe.ingredients.length} ingredients · {formatServings(recipe.portions)}{" "}
                    {recipe.portions === 1 ? "portion" : "portions"}
                  </p>
                  <MeasureRow
                    className="mt-2"
                    size="sm"
                    items={[
                      { value: formatAmount(recipe.calories), unit: "kcal" },
                      { value: formatAmount(recipe.protein), unit: "g protein" },
                      { value: formatAmount(recipe.carbs), unit: "g carbs" },
                      { value: formatAmount(recipe.fat), unit: "g fat" },
                    ]}
                  />
                  {portion && recipe.portions !== 1 ? (
                    <p className="mt-1">
                      <Measure value={formatAmount(portion.calories)} unit="kcal per portion" size="sm" />
                    </p>
                  ) : null}
                  </PressScale>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

function MacroList({
  label,
  calories,
  protein,
  carbs,
  fat,
}: {
  label: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-unit text-muted-foreground">{label}</p>
      <Measure value={formatAmount(calories)} unit="kcal" size="lg" />
      <MeasureRow
        size="sm"
        items={[
          { value: formatAmount(protein), unit: "g protein" },
          { value: formatAmount(carbs), unit: "g carbs" },
          { value: formatAmount(fat), unit: "g fat" },
        ]}
      />
    </div>
  );
}

function lineDetail(
  line: { servings: number | null; calories: number | null } | undefined,
  amount: string,
): string {
  if (!amount.trim()) return "Enter grams or milliliters.";
  if (!line || line.servings == null || line.calories == null) {
    return "This amount cannot be converted to the catalog serving.";
  }
  return `${formatServings(line.servings)} servings · ${formatAmount(line.calories)} kcal`;
}

function formatServings(value: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value);
}

function toIngredients(lines: readonly DraftLine[]): RecipeIngredient[] {
  return lines.flatMap((line) => {
    const amount = Number(line.amount);
    if (!line.amount.trim() || !Number.isFinite(amount)) return [];
    return [{ food: line.food, amount, unit: line.unit }];
  });
}

function updateLine(
  setLines: (update: (current: DraftLine[]) => DraftLine[]) => void,
  foodId: number,
  patch: Partial<DraftLine>,
) {
  setLines((current) => current.map((entry) => (entry.food.id === foodId ? { ...entry, ...patch } : entry)));
}

function changeUnit(
  setLines: (update: (current: DraftLine[]) => DraftLine[]) => void,
  line: DraftLine,
  unit: MeasureUnit,
) {
  setLines((current) =>
    current.map((entry) => {
      if (entry.food.id !== line.food.id || entry.unit === unit) return entry;
      const parsed = Number(entry.amount);
      const converted = Number.isFinite(parsed)
        ? convertAmount(parsed, entry.unit, unit, gramsPerMilliliter(entry.food.name))
        : null;
      if (converted == null && entry.amount.trim() !== "") return entry;
      return {
        ...entry,
        unit,
        amount: converted == null ? entry.amount : String(Math.round(converted * 100) / 100),
      };
    }),
  );
}
