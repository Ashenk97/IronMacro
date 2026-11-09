export interface MasterExercise {
  id: number;
  slug: string;
  name: string;
  equipment: string | null;
  primary_muscles: string[];
  default_rep_min: number;
  default_rep_max: number;
  gifUrl?: string | null;
}

export function searchExercises(
  catalog: readonly MasterExercise[],
  query: string,
): MasterExercise[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...catalog];

  return catalog.filter((exercise) => {
    const haystack = [exercise.name, exercise.equipment ?? "", ...exercise.primary_muscles]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
