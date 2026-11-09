/** Supplement ids from the saved default stack that are not on this day yet. */
export function uncheckedDefaultIds(
  defaults: readonly number[],
  existing: readonly number[],
): number[] {
  const present = new Set(existing);
  const missing: number[] = [];
  for (const id of defaults) {
    if (!present.has(id) && !missing.includes(id)) missing.push(id);
  }
  return missing;
}
