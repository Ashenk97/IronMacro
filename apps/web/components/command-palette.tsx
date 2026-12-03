"use client";

import { EMPTY_CATALOG_FILTERS, useSetBlocks, performView } from "@ironmacro/db";
import { Dumbbell, Flame, Map, Pill, Timer, UtensilsCrossed } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { searchWebCatalog, type WebCatalogHit } from "@/lib/catalog-search";
import { MASTER_SEARCH_DEBOUNCE_MS } from "@/lib/master-search";
import { addMealLog, searchFoods, type FoodChoice } from "@/lib/nutrition-db";
import { DEFAULT_DAILY_STACK, localDateISO, SUPPLEMENT_STACK, type StackSlug } from "@/lib/nutrition";
import { REST_TIMER_EVENT } from "@/lib/shortcut-sheet";
import { useSupplementStack } from "@/lib/supplement-stack-store";

const NAV = [
  {
    id: "nav-batch-prep",
    label: "Batch Prep Grid",
    href: "/dashboard",
    icon: UtensilsCrossed,
    keywords: "meal prep jars shopping list",
  },
  {
    id: "nav-heatmap",
    label: "Muscle Heatmap",
    href: "/analytics",
    icon: Map,
    keywords: "volume training analytics muscles",
  },
  {
    id: "nav-1rm",
    label: "1RM Matrix",
    href: "/loader",
    icon: Dumbbell,
    keywords: "barbell loader plates one rep max",
  },
] as const;

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<WebCatalogHit[]>([]);
  const [foods, setFoods] = useState<FoodChoice[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setOpen((current) => !current);
    }
    function onOpen() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("ironmacro:command-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("ironmacro:command-palette", onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void Promise.all([
        searchWebCatalog({ text: trimmed, scope: "all", filters: EMPTY_CATALOG_FILTERS }),
        searchFoods(trimmed).catch(() => [] as FoodChoice[]),
      ]).then(([catalog, foodHits]) => {
        if (cancelled) return;
        setSearching(false);
        setHits(catalog.hits.filter((hit) => hit.kind === "exercise" || hit.kind === "ingredient"));
        setFoods(foodHits);
        setNotice(catalog.notice);
      });
    }, MASTER_SEARCH_DEBOUNCE_MS);

    const searchingTimer = window.setTimeout(() => {
      if (!cancelled) setSearching(true);
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(searchingTimer);
    };
  }, [open, query]);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      queueMicrotask(() => {
        setQuery("");
        setHits([]);
        setFoods([]);
        setNotice(null);
        setSearching(false);
      });
    }
  }

  const trimmedQuery = query.trim();
  const showSearchResults = open && trimmedQuery.length >= 2;
  const exerciseHits = showSearchResults ? hits.filter((hit) => hit.kind === "exercise") : [];
  const ingredientHits = showSearchResults ? hits.filter((hit) => hit.kind === "ingredient") : [];
  const foodHits = showSearchResults ? foods : [];
  const resultNotice = showSearchResults ? notice : null;
  const isSearching = showSearchResults ? searching : false;

  const run = useCallback(
    (action: () => void | Promise<void>) => {
      startTransition(() => {
        void Promise.resolve(action()).finally(() => setOpen(false));
      });
    },
    [startTransition],
  );

  function logWorkoutSet() {
    const store = useSetBlocks.getState();
    const session = store.session;
    const view = performView(session);
    if (view?.canCommit) {
      store.commit();
    } else if (!session.performingBlockId && session.blocks[0]) {
      store.perform(session.blocks[0].id);
    }
    router.push("/workout");
  }

  function startRestTimer() {
    const store = useSetBlocks.getState();
    if (store.session.rest.ready) store.startRest();
    router.push("/workout");
  }

  useEffect(() => {
    function onRestTimer() {
      startRestTimer();
    }
    window.addEventListener(REST_TIMER_EVENT, onRestTimer);
    return () => window.removeEventListener(REST_TIMER_EVENT, onRestTimer);
  }, [router]);

  async function toggleDailySupplements() {
    const day = localDateISO();
    await useSupplementStack.getState().hydrate(day);
    const taken = useSupplementStack.getState().taken;
    const allTaken = DEFAULT_DAILY_STACK.every((slug) => taken[slug] === true);
    for (const slug of DEFAULT_DAILY_STACK) {
      const isTaken = useSupplementStack.getState().taken[slug] === true;
      if (allTaken ? isTaken : !isTaken) {
        await useSupplementStack.getState().toggleTaken(slug);
      }
    }
    router.push("/dashboard");
  }

  async function toggleSupplement(slug: StackSlug) {
    const day = localDateISO();
    await useSupplementStack.getState().hydrate(day);
    await useSupplementStack.getState().toggleTaken(slug);
  }

  async function logFood(food: FoodChoice) {
    try {
      await addMealLog({
        day: localDateISO(),
        mealSlot: "lunch",
        food,
        servings: 1,
      });
    } catch {
      // Navigate even if offline/auth blocks the write — dashboard shows the notice.
    }
    router.push("/dashboard");
  }

  function addExerciseFromCatalog(hit: WebCatalogHit) {
    useSetBlocks.getState().addExercise({ exerciseId: hit.id, name: hit.name });
    router.push("/workout");
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Command Palette"
      description="Search actions, navigation, exercises, and foods"
      showCloseButton={false}
      className="border-zinc-800 bg-black shadow-none"
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search actions, exercises, foods…"
      />
      <CommandList>
        <CommandEmpty>{isSearching || pending ? "Searching…" : "No results found."}</CommandEmpty>

        <CommandGroup heading="Quick Actions">
          <CommandItem value="Log Workout Set" onSelect={() => run(logWorkoutSet)}>
            <Dumbbell />
            <span>Log Workout Set</span>
            <CommandShortcut>↵</CommandShortcut>
          </CommandItem>
          <CommandItem value="Start 90s Rest Timer" onSelect={() => run(startRestTimer)}>
            <Timer />
            <span>Start 90s Rest Timer</span>
          </CommandItem>
          <CommandItem value="Toggle Daily Supplements" onSelect={() => run(toggleDailySupplements)}>
            <Pill />
            <span>Toggle Daily Supplements</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Navigation">
          {NAV.map((item) => (
            <CommandItem
              key={item.id}
              value={`${item.label} ${item.keywords}`}
              onSelect={() =>
                run(() => {
                  router.push(item.href);
                })
              }
            >
              <item.icon />
              <span>{item.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Supplements">
          {SUPPLEMENT_STACK.map((item) => (
            <CommandItem
              key={item.slug}
              value={`supplement ${item.name} ${item.detail}`}
              onSelect={() => run(() => toggleSupplement(item.slug))}
            >
              <Pill />
              <span>{item.name}</span>
              <CommandShortcut>check</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>

        {exerciseHits.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading="Exercises">
              {exerciseHits.slice(0, 8).map((hit) => (
                <CommandItem
                  key={`ex-${hit.id}`}
                  value={`exercise ${hit.name}`}
                  onSelect={() => run(() => addExerciseFromCatalog(hit))}
                >
                  <Dumbbell />
                  <span>{hit.name}</span>
                  <CommandShortcut>add</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {foodHits.length > 0 || ingredientHits.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading="Foods">
              {foodHits.slice(0, 8).map((food) => (
                <CommandItem
                  key={`food-${food.id}`}
                  value={`food ${food.name} ${food.brand ?? ""}`}
                  onSelect={() => run(() => logFood(food))}
                >
                  <Flame />
                  <span>
                    {food.name}
                    {food.brand ? ` · ${food.brand}` : ""}
                  </span>
                  <CommandShortcut>log</CommandShortcut>
                </CommandItem>
              ))}
              {foodHits.length === 0
                ? ingredientHits.slice(0, 8).map((hit) => (
                    <CommandItem
                      key={`ing-${hit.id}`}
                      value={`ingredient ${hit.name}`}
                      onSelect={() =>
                        run(() => {
                          router.push(`/search?q=${encodeURIComponent(hit.name)}`);
                        })
                      }
                    >
                      <Flame />
                      <span>{hit.name}</span>
                      <CommandShortcut>open</CommandShortcut>
                    </CommandItem>
                  ))
                : null}
            </CommandGroup>
          </>
        ) : null}

        {resultNotice ? (
          <>
            <CommandSeparator />
            <CommandGroup heading="Catalog">
              <CommandItem disabled value="catalog-notice">
                <span className="text-zinc-500">{resultNotice}</span>
              </CommandItem>
            </CommandGroup>
          </>
        ) : null}
      </CommandList>
    </CommandDialog>
  );
}
