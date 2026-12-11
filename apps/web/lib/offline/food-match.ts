export function matchCachedFoods<T extends { name: string; brand: string | null }>(
  foods: readonly T[],
  query: string,
  limit: number,
): T[] {
  const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 0);
  if (terms.length === 0 || limit <= 0) return [];
  const matches: T[] = [];
  for (const food of foods) {
    const haystack = `${food.name} ${food.brand ?? ""}`.toLowerCase();
    if (!terms.every((term) => haystack.includes(term))) continue;
    matches.push(food);
    if (matches.length >= limit) break;
  }
  return matches;
}
