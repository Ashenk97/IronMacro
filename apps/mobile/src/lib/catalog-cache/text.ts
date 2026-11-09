export function searchTerms(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 0);
}

export function searchHaystack(parts: readonly (string | null | undefined)[]): string {
  return parts
    .flatMap((part) => (part ? part.split(/\s+/) : []))
    .join(" ")
    .trim()
    .toLowerCase();
}

export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

export function formatCatalogNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
