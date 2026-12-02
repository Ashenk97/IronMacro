"use client";

import {
  catalogSearchText,
  EMPTY_CATALOG_FILTERS,
  EQUIPMENT_FILTERS,
  FOOD_TYPE_FILTERS,
  MUSCLE_FILTERS,
  type CatalogFilterSelection,
  type CatalogSearchScope,
  type EquipmentFilterId,
  type FoodTypeId,
  type MuscleFilterId,
} from "@ironmacro/db";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { BlurUp } from "@/components/blur-up";
import { EmptyStateCard } from "@/components/empty-state";
import { CatalogListSkeleton } from "@/components/skeleton";
import { searchWebCatalog, type WebCatalogHit } from "@/lib/catalog-search";
import { MASTER_SEARCH_DEBOUNCE_MS } from "@/lib/master-search";

const SCOPES: { id: CatalogSearchScope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "exercise", label: "Exercises" },
  { id: "ingredient", label: "Ingredients" },
];

const ROW_HEIGHT = 64;

export function CatalogSearch() {
  const listId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<CatalogSearchScope>("all");
  const [filters, setFilters] = useState<CatalogFilterSelection>(EMPTY_CATALOG_FILTERS);
  const [hits, setHits] = useState<readonly WebCatalogHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const text = catalogSearchText(query);
  const activeFilters = filters.muscles.length + filters.equipment.length + filters.foodTypes.length > 0;
  const canSearch = Boolean(text) || activeFilters;

  const virtualizer = useVirtualizer({
    count: hits.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });

  useEffect(() => {
    if (!canSearch) {
      setHits([]);
      setSearching(false);
      setNotice(null);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      void searchWebCatalog({ text: query, scope, filters })
        .then((result) => {
          if (cancelled) return;
          setHits(result.hits);
          setNotice(result.notice);
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setHits([]);
          setNotice(error instanceof Error ? error.message : "Could not search the catalog.");
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, MASTER_SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canSearch, filters, query, scope]);

  const summary = useMemo(() => {
    if (searching && hits.length === 0) return null;
    if (!canSearch) return "Choose a muscle, equipment, or food type, or type at least two characters.";
    return hits.length === 1 ? "1 match" : `${hits.length.toLocaleString("en")} matches`;
  }, [canSearch, hits.length, searching]);

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-page-title">Search</h1>
        {summary ? <p className="text-sm text-muted-foreground">{summary}</p> : null}
      </div>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">Search exercises and ingredients</span>
        <input
          value={query}
          placeholder="Search exercises and ingredients"
          aria-controls={listId}
          onChange={(event) => setQuery(event.target.value)}
          className="h-10 rounded-full border border-input bg-background px-4"
        />
      </label>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Catalog">
        {SCOPES.map((item) => (
          <FilterButton
            key={item.id}
            label={item.label}
            pressed={item.id === scope}
            onClick={() => setScope(item.id)}
          />
        ))}
      </div>

      {scope !== "ingredient" ? (
        <>
          <FilterGroup
            label="Muscle"
            options={MUSCLE_FILTERS}
            selected={filters.muscles}
            onToggle={(id) => setFilters({ ...filters, muscles: toggle(filters.muscles, id) })}
          />
          <FilterGroup
            label="Equipment"
            options={EQUIPMENT_FILTERS}
            selected={filters.equipment}
            onToggle={(id) => setFilters({ ...filters, equipment: toggle(filters.equipment, id) })}
          />
        </>
      ) : null}
      {scope !== "exercise" ? (
        <FilterGroup
          label="Food type"
          options={FOOD_TYPE_FILTERS}
          selected={filters.foodTypes}
          onToggle={(id) => setFilters({ ...filters, foodTypes: toggle(filters.foodTypes, id) })}
        />
      ) : null}

      {notice ? (
        <p role="alert" className="text-sm text-muted-foreground">
          {notice}
        </p>
      ) : null}

      <div
        id={listId}
        ref={scrollRef}
        data-catalog-results=""
        data-result-count={hits.length}
        className="h-[min(70vh,640px)] overflow-auto rounded-lg border border-border"
      >
        {hits.length === 0 ? (
          searching ? (
            <CatalogListSkeleton />
          ) : (
            <EmptyStateCard
              scene="empty-search"
              headline="No matches"
              description={emptyLabel(query, canSearch)}
              actionLabel="+ Try another search"
              entryLabel="Search"
              entryPlaceholder="Search exercises and ingredients"
              onSubmit={(value) => setQuery(value)}
              className="py-10"
            />
          )
        ) : (
          <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const hit = hits[virtualRow.index];
              if (!hit) return null;
              return (
                <article
                  key={hit.key}
                  className="absolute top-0 left-0 flex h-16 w-full items-center gap-3 border-b border-border px-4"
                  style={{ height: virtualRow.size, transform: `translateY(${virtualRow.start}px)` }}
                >
                  {hit.imageUrl ? (
                    <BlurUp src={hit.imageUrl} alt="" className="size-10 shrink-0 rounded-full" />
                  ) : (
                    <span className="size-10 shrink-0 rounded-full bg-muted" aria-hidden />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{hit.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {hit.detail ? `${hit.kindLabel} · ${hit.detail}` : hit.kindLabel}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function FilterGroup<T extends string>({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  selected: readonly T[];
  onToggle: (id: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2 border-0 p-0">
      <legend className="text-xs text-muted-foreground">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <FilterButton
            key={option.id}
            label={option.label}
            pressed={selected.includes(option.id)}
            onClick={() => onToggle(option.id)}
          />
        ))}
      </div>
    </fieldset>
  );
}

function FilterButton({
  label,
  pressed,
  onClick,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-sm ${
        pressed ? "bg-foreground text-background" : "bg-muted text-foreground"
      }`}
    >
      {label}
    </button>
  );
}

function toggle<T extends MuscleFilterId | EquipmentFilterId | FoodTypeId>(current: readonly T[], id: T): T[] {
  return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
}

function emptyLabel(query: string, canSearch: boolean): string {
  if (!canSearch) return "Results appear here after you filter or type a name.";
  const trimmed = query.trim();
  if (!trimmed) return "No catalog rows match those filters.";
  return `No catalog rows match “${trimmed}” with the selected filters.`;
}
