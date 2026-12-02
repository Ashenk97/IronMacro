"use client";

import {
  groupGroceryByAisle,
  type AggregatedGroceryNeed,
  type PantryStock,
} from "@ironmacro/db";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  aisleGroupsFromItems,
  buildShoppingNeeds,
  loadActiveGroceryList,
  loadPlannerRecipes,
  publishGroceryList,
  setGroceryItemChecked,
  subscribeGroceryItems,
  type ActiveGroceryList,
  type GroceryListItemRow,
} from "@/lib/grocery-db";
import type { SavedRecipe } from "@/lib/recipe-db";

const DEMO_RECIPES: SavedRecipe[] = [
  {
    id: -1,
    name: "Overnight oats",
    portions: 1,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    ingredients: [
      { foodId: 101, name: "Rolled oats", amount: 0.5, unit: "cup", servings: 1 },
      { foodId: 102, name: "Whole milk", amount: 200, unit: "ml", servings: 1 },
      { foodId: 103, name: "Chia seeds", amount: 1, unit: "tbsp", servings: 1 },
      { foodId: 104, name: "Blueberries", amount: 40, unit: "g", servings: 1 },
    ],
  },
  {
    id: -2,
    name: "Lunch bowls",
    portions: 1,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    ingredients: [
      { foodId: 105, name: "Chicken breast", amount: 120, unit: "g", servings: 1 },
      { foodId: 106, name: "Spinach", amount: 60, unit: "g", servings: 1 },
      { foodId: 107, name: "Brown rice", amount: 0.75, unit: "cup", servings: 1 },
      { foodId: 102, name: "Whole milk", amount: 1, unit: "tbsp", servings: 1 },
    ],
  },
];

export function SmartGroceryAggregator() {
  const [recipes, setRecipes] = useState<SavedRecipe[]>(DEMO_RECIPES);
  const [servings, setServings] = useState<Record<number, number>>({ [-1]: 5, [-2]: 6 });
  const [pantry, setPantry] = useState<Record<number, string>>({});
  const [list, setList] = useState<ActiveGroceryList | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshList = useCallback(() => {
    void loadActiveGroceryList().then((result) => {
      setList(result.list);
      if (result.notice) setNotice(result.notice);
    });
  }, []);

  useEffect(() => {
    void loadPlannerRecipes().then((library) => {
      if (library.recipes.length > 0) {
        setRecipes(library.recipes);
        setServings(
          Object.fromEntries(library.recipes.map((recipe) => [recipe.id, recipe.id === library.recipes[0]?.id ? 5 : 0])),
        );
      }
      if (library.notice) setNotice(library.notice);
    });
    refreshList();
  }, [refreshList]);

  useEffect(() => {
    if (!list?.id) return;
    return subscribeGroceryItems(list.id, refreshList);
  }, [list?.id, refreshList]);

  const pantryStock = useMemo((): PantryStock[] => {
    return Object.entries(pantry).flatMap(([foodId, raw]) => {
      const amount = Number(raw);
      if (!Number.isFinite(amount) || amount <= 0) return [];
      const recipeFood = recipes
        .flatMap((recipe) => recipe.ingredients)
        .find((ingredient) => ingredient.foodId === Number(foodId));
      return [
        {
          foodId: Number(foodId),
          amount,
          unit: recipeFood?.unit ?? "g",
        },
      ];
    });
  }, [pantry, recipes]);

  const preview = useMemo(
    () => buildShoppingNeeds(recipes, servings, pantryStock),
    [pantryStock, recipes, servings],
  );
  const previewGroups = useMemo(() => groupGroceryByAisle(preview), [preview]);
  const liveGroups = useMemo(
    () => (list ? aisleGroupsFromItems(list.items) : []),
    [list],
  );

  async function publish() {
    if (preview.length === 0) {
      setNotice("Select recipe servings first.");
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const next = await publishGroceryList({
        title: "Weekly groceries",
        needs: preview,
      });
      setList(next);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not publish the grocery list.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleItem(item: GroceryListItemRow) {
    const next = !item.checked;
    setList((current) =>
      current
        ? {
            ...current,
            items: current.items.map((row) => (row.id === item.id ? { ...row, checked: next } : row)),
          }
        : current,
    );
    try {
      await setGroceryItemChecked(item.id, next);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update that item.");
      refreshList();
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-10">
      <header className="flex max-w-2xl flex-col gap-2">
        <p className="text-meta text-muted-foreground">Smart grocery aggregator</p>
        <h1 className="text-page-title">Weekly shopping list</h1>
        <p className="text-muted-foreground">
          Pick batch recipes, normalize cups and spoons into grams or liters, deduct pantry stock,
          then sync an aisle checklist to your phone.
        </p>
      </header>

      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-6">
          <h2 className="text-section-title">Planned batches</h2>
          <ul className="flex flex-col gap-3">
            {recipes.map((recipe) => (
              <li
                key={recipe.id}
                className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-black p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">{recipe.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {recipe.ingredients.length} ingredients · set jars or bowls
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Servings</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={servings[recipe.id] ?? 0}
                    aria-label={`${recipe.name} servings`}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setServings((current) => ({
                        ...current,
                        [recipe.id]: Number.isFinite(value) ? Math.max(0, Math.min(30, value)) : 0,
                      }));
                    }}
                    className="h-9 w-20 rounded-lg border border-zinc-800 bg-black px-2 font-mono tabular-nums"
                  />
                </label>
              </li>
            ))}
          </ul>

          <h2 className="text-section-title">In pantry</h2>
          <ul className="flex flex-col gap-2">
            {uniqueFoods(recipes).map((food) => (
              <li key={food.foodId} className="flex items-center justify-between gap-3 text-sm">
                <span>{food.name}</span>
                <input
                  inputMode="decimal"
                  placeholder={`0 ${food.unit}`}
                  aria-label={`${food.name} in pantry`}
                  value={pantry[food.foodId] ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setPantry((current) => ({ ...current, [food.foodId]: value }));
                  }}
                  className="h-9 w-28 rounded-lg border border-zinc-800 bg-black px-2 font-mono tabular-nums"
                />
              </li>
            ))}
          </ul>

          <Button type="button" onClick={() => void publish()} disabled={busy || preview.length === 0}>
            {busy ? "Publishing…" : "Publish aisle checklist"}
          </Button>
        </div>

        <div className="flex flex-col gap-6">
          <div>
            <h2 className="text-section-title">Normalized preview</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Deduplicated by master food id after unit conversion and pantry deduction.
            </p>
            <AislePreview groups={previewGroups.map((group) => ({ aisle: group.aisle, items: group.items }))} />
          </div>

          <div>
            <h2 className="text-section-title">Live aisle checklist</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {list
                ? `${list.title} · tap items off on your phone in the store.`
                : "Publish a list to enable realtime check-offs."}
            </p>
            {list ? (
              <div className="mt-4 flex flex-col gap-5">
                {liveGroups.map((group) => (
                  <div key={group.aisle} className="flex flex-col gap-2">
                    <p className="text-meta text-muted-foreground">{group.aisle}</p>
                    {group.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void toggleItem(item)}
                        className="flex items-center justify-between rounded-xl border border-zinc-800 bg-black px-3 py-3 text-left"
                      >
                        <span className={item.checked ? "text-muted-foreground line-through" : undefined}>
                          {item.name}
                        </span>
                        <span className="font-mono text-sm tabular-nums text-muted-foreground">
                          {item.displayQuantity}
                        </span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function AislePreview({
  groups,
}: {
  groups: { aisle: string; items: AggregatedGroceryNeed[] }[];
}) {
  if (groups.length === 0) {
    return <p className="mt-4 text-sm text-muted-foreground">No shopping quantity left after pantry deduction.</p>;
  }
  return (
    <div className="mt-4 flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.aisle} className="flex flex-col gap-2">
          <p className="text-meta text-muted-foreground">{group.aisle}</p>
          {group.items.map((item) => (
            <div
              key={item.foodId}
              className="flex items-baseline justify-between gap-3 rounded-xl border border-zinc-800 bg-black px-3 py-2"
            >
              <span className="text-sm">{item.name}</span>
              <span className="font-mono text-sm tabular-nums text-muted-foreground">
                {item.displayQuantity}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function uniqueFoods(recipes: readonly SavedRecipe[]) {
  const map = new Map<number, { foodId: number; name: string; unit: string }>();
  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients) {
      if (!map.has(ingredient.foodId)) {
        map.set(ingredient.foodId, {
          foodId: ingredient.foodId,
          name: ingredient.name,
          unit: ingredient.unit,
        });
      }
    }
  }
  return [...map.values()];
}
