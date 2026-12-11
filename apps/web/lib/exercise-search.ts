"use client";

import { customEquipmentLabel, EMPTY_CATALOG_FILTERS } from "@ironmacro/db";

import { searchWebCatalog } from "@/lib/catalog-search";
import { loadCustomExercises } from "@/lib/custom-exercises";

export interface ExerciseChoice {
  id: number;
  name: string;
}

export async function searchExercises(query: string): Promise<ExerciseChoice[]> {
  const [{ hits }, custom] = await Promise.all([
    searchWebCatalog({
      text: query,
      scope: "exercise",
      filters: EMPTY_CATALOG_FILTERS,
    }),
    loadCustomExercises().catch(() => []),
  ]);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const customHits = custom
    .filter((exercise) => {
      const haystack = `${exercise.name} ${customEquipmentLabel(exercise.equipment)}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    })
    .map((exercise) => ({ id: exercise.localId, name: exercise.name }));
  const catalogHits = hits
    .filter((hit) => hit.kind === "exercise")
    .map((hit) => ({ id: hit.id, name: hit.name }));
  return [...customHits, ...catalogHits];
}

export function exerciseResultLabel(item: ExerciseChoice): string {
  return item.name;
}
