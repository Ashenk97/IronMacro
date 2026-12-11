"use client";

import { useStarterTemplates } from "@ironmacro/db";
import { useEffect, useMemo, useRef, useState } from "react";

import { BatchPrepTable } from "@/components/batch-prep-table";
import { ingredientResultLabel, MasterSearch } from "@/components/master-search";
import { Button } from "@/components/ui/button";
import {
  clampJars,
  convertAmount,
  gramsPerMilliliter,
  MAX_JARS,
  normalizeUnit,
  preferredUnit,
  PREP_SEARCHES,
  scaleBatch,
  type MeasureUnit,
  type ServingRatio,
} from "@/lib/batch-scale";
import { EmptyStateCard } from "@/components/empty-state";
import { MeasureRow } from "@/components/measure";
import { formatAmount } from "@/lib/nutrition";
import { readBatchDraft, writeBatchDraft } from "@/lib/offline/batch-draft";
import { searchFoods, type FoodChoice } from "@/lib/nutrition-db";

interface RatioDraft {
  food: FoodChoice;
  amount: string;
  unit: MeasureUnit;
}

export function BatchPrepCalculator() {
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<RatioDraft[]>([]);
  const [jars, setJars] = useState(1);
  const [draftReady, setDraftReady] = useState(false);
  const staged = useStarterTemplates((state) => state.batch);
  const batchEpoch = useStarterTemplates((state) => state.batchEpoch);

  useEffect(() => {
    let cancelled = false;
    void readBatchDraft().then((draft) => {
      if (cancelled) return;
      if (useStarterTemplates.getState().batch) {
        setDraftReady(true);
        return;
      }
      if (draft) {
        setLines(draft.lines);
        setJars(draft.jars);
      }
      setDraftReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const seenEpoch = useRef(batchEpoch);
  useEffect(() => {
    if (seenEpoch.current === batchEpoch) return;
    seenEpoch.current = batchEpoch;
    setLines([]);
    setJars(1);
  }, [batchEpoch]);

  useEffect(() => {
    if (!staged) return;
    setLines(
      staged.lines.map((line) => ({
        food: {
          id: line.id,
          name: line.name,
          brand: null,
          servingSize: line.servingSize,
          servingUnit: line.servingUnit,
          calories: line.calories,
          protein: line.protein,
          carbs: line.carbs,
          fat: line.fat,
          fiber: line.fiber,
        },
        amount: String(line.amount),
        unit: line.unit,
      })),
    );
    setJars(staged.jars);
    setDraftReady(true);
  }, [staged]);

  useEffect(() => {
    if (!draftReady) return;
    void writeBatchDraft({ lines, jars });
  }, [draftReady, lines, jars]);

  const scaled = useMemo(() => scaleBatch(toRatios(lines), jars), [lines, jars]);

  function addFood(food: FoodChoice) {
    setLines((current) => {
      if (current.some((line) => line.food.id === food.id)) return current;
      return [...current, { food, amount: "", unit: preferredUnit(food.name) }];
    });
    setQuery("");
  }

  return (
    <section className="flex flex-col gap-4">
      <div id="batch-prep-grid" className="no-print flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-section-title">Batch prep dashboard</h2>
          <p className="text-sm text-muted-foreground">
            Pick catalog ingredients such as rolled oats, Greek yogurt, and chia seeds. The slider
            builds the batch total. Edit a total when the pantry has less, and one serving and each
            jar update from that amount.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {PREP_SEARCHES.map((name) => (
            <Button
              key={name}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuery(name)}
            >
              {name}
            </Button>
          ))}
        </div>

        <MasterSearch
          label="Ingredient"
          placeholder="Search the food catalog"
          value={query}
          onValueChange={setQuery}
          search={searchFoods}
          itemLabel={ingredientResultLabel}
          onSelect={addFood}
        />

        <div className="flex flex-col gap-3">
          {lines.map((line) => (
            <div key={line.food.id} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_8rem_6rem_auto] sm:items-end">
              <div className="text-sm">
                <p className="font-medium">{line.food.name}</p>
                <MeasureRow
                  className="mt-1"
                  size="sm"
                  items={[
                    { value: formatAmount(line.food.calories), unit: "kcal" },
                    { value: formatAmount(line.food.servingSize), unit: `${line.food.servingUnit || "g"} serving` },
                  ]}
                />
              </div>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">One jar</span>
                <input
                  value={line.amount}
                  inputMode="decimal"
                  aria-label={`${line.food.name} per jar`}
                  onChange={(event) => {
                    const amount = event.target.value;
                    setLines((current) =>
                      current.map((entry) =>
                        entry.food.id === line.food.id ? { ...entry, amount } : entry,
                      ),
                    );
                  }}
                  className="h-9 rounded-lg border border-input bg-background px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Unit</span>
                <select
                  value={line.unit}
                  aria-label={`${line.food.name} unit`}
                  onChange={(event) => {
                    const unit = event.target.value === "ml" ? "ml" : "g";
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
                          amount: converted == null ? entry.amount : String(roundInput(converted)),
                        };
                      }),
                    );
                  }}
                  className="h-9 rounded-lg border border-input bg-background px-2"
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
                onClick={() =>
                  setLines((current) => current.filter((entry) => entry.food.id !== line.food.id))
                }
              >
                Remove
              </Button>
            </div>
          ))}
        </div>

        <label id="batch-prep-jars" className="flex flex-col gap-2 text-sm">
          <span className="flex items-center justify-between">
            <span className="text-muted-foreground">Batch multiplier</span>
            <span className="font-medium">
              {jars} {jars === 1 ? "jar" : "jars"}
            </span>
          </span>
          <input
            type="range"
            min={1}
            max={MAX_JARS}
            step={1}
            value={jars}
            aria-label="Batch multiplier"
            aria-valuemin={1}
            aria-valuemax={MAX_JARS}
            aria-valuenow={jars}
            aria-valuetext={`${jars} ${jars === 1 ? "jar" : "jars"}`}
            onChange={(event) => setJars(clampJars(Number(event.target.value)))}
          />
        </label>

        <Button type="button" variant="outline" className="self-start" onClick={() => window.print()}>
          Print shopping list
        </Button>
      </div>

      <div id="batch-prep-reverse" className="batch-print flex flex-col gap-4 rounded-xl border border-border p-4">
        <div>
          <h3 className="text-section-title">Shopping list</h3>
          <p className="text-sm text-muted-foreground">
            {scaled.jars} {scaled.jars === 1 ? "jar" : "jars"}
          </p>
          <p id="batch-prep-per-jar" className="text-sm text-muted-foreground">
            Edit a batch total in the sheet. Each jar is rebuilt from that amount.
          </p>
        </div>
        {scaled.items.length === 0 ? (
          <EmptyStateCard
            scene="empty-prep"
            headline="No jars yet"
            description="Search the catalog, then name a first ingredient to start scaling a jar."
            actionLabel="+ Add first ingredient"
            entryLabel="Ingredient"
            entryPlaceholder="Chicken breast"
            onSubmit={(value) => setQuery(value)}
          />
        ) : (
          <BatchPrepTable
            scaled={scaled}
            lines={toRatios(lines)}
            onServingAmount={(foodId, amount) => {
              setLines((current) =>
                current.map((entry) =>
                  entry.food.id === foodId ? { ...entry, amount: String(amount) } : entry,
                ),
              );
            }}
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <p className="text-unit text-muted-foreground">Each jar</p>
            <MeasureRow
              size="md"
              items={[
                { value: formatAmount(scaled.perJar.calories), unit: "kcal" },
                { value: formatAmount(scaled.perJar.protein), unit: "g protein" },
                { value: formatAmount(scaled.perJar.carbs), unit: "g carbs" },
                { value: formatAmount(scaled.perJar.fat), unit: "g fat" },
              ]}
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-unit text-muted-foreground">Batch</p>
            <MeasureRow
              size="md"
              items={[
                { value: formatAmount(scaled.batch.calories), unit: "kcal" },
                { value: formatAmount(scaled.batch.protein), unit: "g protein" },
                { value: formatAmount(scaled.batch.carbs), unit: "g carbs" },
                { value: formatAmount(scaled.batch.fat), unit: "g fat" },
              ]}
            />
          </div>
        </div>
        {scaled.totalsComplete ? null : (
          <p className="text-sm text-muted-foreground">
            Macro totals skip an ingredient when its catalog serving cannot be converted into the amount you
            entered.
          </p>
        )}
      </div>
    </section>
  );
}

function toRatios(lines: readonly RatioDraft[]): ServingRatio[] {
  return lines.flatMap((line) => {
    const amount = Number(line.amount);
    if (!Number.isFinite(amount)) return [];
    return [{ food: line.food, amount, unit: line.unit }];
  });
}

function roundInput(value: number): number {
  return Math.round(value * 100) / 100;
}
