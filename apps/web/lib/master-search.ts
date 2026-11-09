export const MASTER_SEARCH_LIMIT = 5000;
export const MASTER_SEARCH_VISIBLE_ROWS = 10;
export const MASTER_SEARCH_ROW_HEIGHT = 40;
export const MASTER_SEARCH_DEBOUNCE_MS = 250;

const SEARCH_TEXT = /[^\p{L}\p{N}\s'-]/gu;

export function foodSearchText(query: string): string | null {
  const cleaned = query.replace(SEARCH_TEXT, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length < 2) return null;
  return cleaned.slice(0, 80);
}
