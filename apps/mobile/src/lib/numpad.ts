export type NumpadField = "weight" | "reps";

export function applyNumpadKey(value: string, key: string, field: NumpadField): string {
  if (key === "backspace") return value.slice(0, -1);

  if (key === ".") {
    if (field !== "weight" || value.includes(".")) return value;
    return value === "" ? "0." : `${value}.`;
  }

  if (!/^\d$/.test(key)) return value;

  if (field === "reps") {
    if (value === "0") return key;
    const next = `${value}${key}`;
    const reps = Number(next);
    if (next.length > 4 || reps > 1000) return value;
    return next;
  }

  const next = value === "0" ? key : `${value}${key}`;
  const [whole = "", fraction] = next.split(".");
  if (whole.length > 4 || (fraction !== undefined && fraction.length > 2)) return value;
  const weight = Number(next);
  if (!Number.isFinite(weight) || weight > 9999) return value;
  return next;
}

export function weightIncreased(previous: string, next: string): boolean {
  if (previous === next) return false;
  const before = previous === "" ? 0 : Number(previous);
  const after = Number(next);
  if (!Number.isFinite(before) || !Number.isFinite(after)) return false;
  return after > before;
}

export function parseWeight(value: string): number | null {
  if (value === "" || value === "." || value.endsWith(".")) return null;
  const weight = Number(value);
  if (!Number.isFinite(weight) || weight < 0 || weight > 9999) return null;
  return Math.round(weight * 100) / 100;
}

export function parseReps(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const reps = Number(value);
  if (reps < 1 || reps > 1000) return null;
  return reps;
}
