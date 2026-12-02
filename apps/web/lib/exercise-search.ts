"use client";

import { EMPTY_CATALOG_FILTERS } from "@ironmacro/db";

import { searchWebCatalog } from "@/lib/catalog-search";

export interface ExerciseChoice {
  id: number;
  name: string;
}

export async function searchExercises(query: string): Promise<ExerciseChoice[]> {
  const { hits } = await searchWebCatalog({
    text: query,
    scope: "exercise",
    filters: EMPTY_CATALOG_FILTERS,
  });
  return hits
    .filter((hit) => hit.kind === "exercise")
    .map((hit) => ({ id: hit.id, name: hit.name }));
}

export function exerciseResultLabel(item: ExerciseChoice): string {
  return item.name;
}
