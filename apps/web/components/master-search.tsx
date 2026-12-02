"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

import { EmptyStateCard } from "@/components/empty-state";
import { InvisibleInput } from "@/components/invisible-input";
import { PressScale } from "@/components/press-scale";
import { formatAmount } from "@/lib/nutrition";
import type { FoodChoice } from "@/lib/nutrition-db";
import {
  foodSearchText,
  MASTER_SEARCH_DEBOUNCE_MS,
  MASTER_SEARCH_ROW_HEIGHT,
  MASTER_SEARCH_VISIBLE_ROWS,
} from "@/lib/master-search";

interface MasterSearchProps<T extends { id: number }> {
  label: string;
  placeholder: string;
  value: string;
  onValueChange: (value: string) => void;
  search: (query: string) => Promise<readonly T[]>;
  itemLabel: (item: T) => string;
  onSelect: (item: T) => void;
  suspend?: boolean;
  debounceMs?: number;
  variant?: "boxed" | "line";
}

export function MasterSearch<T extends { id: number }>({
  label,
  placeholder,
  value,
  onValueChange,
  search,
  itemLabel,
  onSelect,
  suspend = false,
  debounceMs = MASTER_SEARCH_DEBOUNCE_MS,
  variant = "boxed",
}: MasterSearchProps<T>) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [results, setResults] = useState<readonly T[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const query = foodSearchText(value);
  const listOpen = !suspend && !dismissed && results.length > 0;
  const listHeight =
    Math.min(results.length, MASTER_SEARCH_VISIBLE_ROWS) * MASTER_SEARCH_ROW_HEIGHT;

  const virtualizer = useVirtualizer({
    count: listOpen ? results.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => MASTER_SEARCH_ROW_HEIGHT,
    overscan: 1,
    initialRect: {
      width: 320,
      height: MASTER_SEARCH_VISIBLE_ROWS * MASTER_SEARCH_ROW_HEIGHT,
    },
  });

  useEffect(() => {
    setDismissed(false);
  }, [value]);

  useEffect(() => {
    if (suspend || !query) {
      setResults([]);
      setSearching(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      void search(query)
        .then((rows) => {
          if (cancelled) return;
          setResults(rows);
          setError(null);
        })
        .catch((caught: unknown) => {
          if (cancelled) return;
          setResults([]);
          setError(caught instanceof Error ? caught.message : "Could not search foods.");
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [debounceMs, query, search, suspend]);

  useEffect(() => {
    if (!listOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setDismissed(true);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [listOpen]);

  const showEmpty = Boolean(query) && !suspend && !searching && !error && results.length === 0;

  return (
    <div ref={rootRef} className="relative flex flex-col gap-1 text-sm">
      {variant === "line" ? (
        <InvisibleInput
          label={placeholder}
          aria-label={label}
          value={value}
          aria-expanded={listOpen}
          aria-controls={listOpen ? listId : undefined}
          aria-autocomplete="list"
          onFocus={() => setDismissed(false)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setDismissed(true);
          }}
          onChange={(event) => onValueChange(event.target.value)}
        />
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground">{label}</span>
          <input
            value={value}
            placeholder={placeholder}
            aria-expanded={listOpen}
            aria-controls={listOpen ? listId : undefined}
            aria-autocomplete="list"
            onFocus={() => setDismissed(false)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setDismissed(true);
            }}
            onChange={(event) => onValueChange(event.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-3"
          />
        </label>
      )}
      {searching ? <p className="text-sm text-muted-foreground">Searching foods…</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {showEmpty ? (
        <EmptyStateCard
          scene="empty-search"
          headline="No matches"
          description="No catalog foods match that search. Try another name."
          actionLabel="+ Try another search"
          entryLabel="Search"
          entryPlaceholder="Search the food catalog"
          onSubmit={(value) => onValueChange(value)}
          className="py-6"
        />
      ) : null}
      {listOpen ? (
        <div className="absolute top-full right-0 left-0 z-30 mt-1 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-md dark:shadow-none">
          <p className="border-b border-border px-2 py-1 text-xs text-muted-foreground">
            {formatAmount(results.length)} ingredients
          </p>
          <div
            id={listId}
            ref={scrollRef}
            data-master-search-results=""
            data-result-count={results.length}
            className="overflow-auto"
            style={{ height: listHeight }}
          >
            <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const item = results[virtualRow.index];
                if (!item) return null;
                return (
                  <div
                    key={item.id}
                    className="absolute top-0 left-0 w-full"
                    style={{
                      height: virtualRow.size,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  >
                    <PressScale className="h-full w-full">
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        onSelect(item);
                        setDismissed(true);
                      }}
                      className="h-10 w-full truncate border-0 bg-transparent px-2 text-left text-sm hover:bg-muted"
                    >
                      {itemLabel(item)}
                    </button>
                    </PressScale>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function mealResultLabel(food: FoodChoice): string {
  const brand = food.brand ? ` · ${food.brand}` : "";
  return `${food.name}${brand} · ${formatAmount(food.calories)} kcal`;
}

export function ingredientResultLabel(food: FoodChoice): string {
  const brand = food.brand ? ` · ${food.brand}` : "";
  return `${food.name}${brand} · ${formatAmount(food.servingSize)} ${food.servingUnit}`;
}
