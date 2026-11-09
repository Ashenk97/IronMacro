import {
  catalogRequestPlan,
  queryFilteredCatalog,
  type CatalogFilterSelection,
  type CatalogQueryHit,
  type CatalogQuerySource,
  type RemoteCatalogHits,
} from "@ironmacro/db";

import { readCachedExercises } from "@/lib/exercise-catalog";
import { supabase } from "@/lib/supabase";

import { collectExercises, collectIngredients, type CatalogSource } from "./remote.ts";
import { openSqliteCatalogStore } from "./sqlite.ts";
import type { CatalogStore } from "./store.ts";
import type { CatalogCounts, CatalogHit, CatalogScope } from "./types.ts";

const SIGN_IN_NOTICE = "Sign in to search branded foods and your recipes.";

export async function searchCatalog(query: string, scope: CatalogScope, filters?: CatalogFilterSelection) {
  const store = await openSqliteCatalogStore();
  return store.search(query, scope, filters);
}

export async function searchFilteredCatalog(
  query: string,
  scope: CatalogScope,
  filters: CatalogFilterSelection,
): Promise<{ remote: RemoteCatalogHits | null; notice: string | null }> {
  const plan = catalogRequestPlan({ ...filters, text: query, scope, cachedRaw: true });
  if (!plan.exercises && !plan.foods && !plan.recipes) return { remote: null, notice: null };
  if (!supabase) return { remote: null, notice: accountNotice(plan) };

  const { data, error } = await supabase.auth.getUser();
  if (!data.user) {
    if (error && error.name !== "AuthSessionMissingError") throw new Error(error.message);
    return { remote: null, notice: accountNotice(plan) };
  }

  const remote = await queryFilteredCatalog(supabase as unknown as CatalogQuerySource, {
    ...filters,
    text: query,
    scope,
    userId: data.user.id,
    cachedRaw: true,
  });
  return { remote, notice: null };
}

export function mergeCatalogHits(
  local: readonly CatalogHit[],
  remote: RemoteCatalogHits,
  scope: CatalogScope,
): CatalogHit[] {
  const exercises =
    remote.exercises && remote.exercises.length > 0
      ? remote.exercises
      : local.filter((hit) => hit.kind === "exercise");
  const foods = [
    ...local.filter((hit) => hit.kind !== "exercise"),
    ...(remote.foods ?? []),
    ...(remote.recipes ?? []),
  ];
  return [...exercises, ...foods]
    .filter((hit) => matchesScope(hit, scope))
    .sort((left, right) => left.name.localeCompare(right.name, "en", { sensitivity: "base" }) || left.id - right.id);
}

function matchesScope(hit: CatalogQueryHit, scope: CatalogScope): boolean {
  if (scope === "exercise") return hit.kind === "exercise";
  if (scope === "ingredient") return hit.kind !== "exercise";
  return true;
}

function accountNotice(plan: { foods: boolean; recipes: boolean; brand: string }): string | null {
  if (plan.recipes || (plan.foods && plan.brand !== "raw")) return SIGN_IN_NOTICE;
  return null;
}

export async function refreshCatalogCache(): Promise<CatalogCounts> {
  const store = await openSqliteCatalogStore();
  await importLegacyExercises(store);
  if (!supabase) return store.counts();

  const { data, error } = await supabase.auth.getUser();
  if (!data.user) {
    if (error && error.name !== "AuthSessionMissingError") throw new Error(error.message);
    return store.counts();
  }

  const source = supabase as unknown as CatalogSource;
  const exercises = await collectExercises(source);
  const ingredients = await collectIngredients(source);
  await store.replaceExercises(exercises);
  await store.replaceIngredients(ingredients);
  return store.counts();
}

async function importLegacyExercises(store: CatalogStore): Promise<void> {
  const counts = await store.counts();
  if (counts.exercises > 0) return;
  const cached = await readCachedExercises();
  if (cached.length === 0) return;
  await store.replaceExercises(
    cached.map((exercise) => ({
      id: exercise.id,
      name: exercise.name,
      equipment: exercise.equipment,
      primaryMuscles: exercise.primary_muscles,
      gifUrl: exercise.gifUrl,
    })),
  );
}
