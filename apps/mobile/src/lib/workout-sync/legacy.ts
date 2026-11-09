export interface LegacyLoggedSet {
  exerciseId: number;
  exerciseName: string;
  weightKg: number;
  reps: number;
  setNumber: number;
}

export function parseLegacySession(raw: string): LegacyLoggedSet[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isLegacySet);
  } catch {
    return [];
  }
}

function isLegacySet(value: unknown): value is LegacyLoggedSet {
  if (!value || typeof value !== "object") return false;
  const set = value as Record<string, unknown>;
  return (
    Number.isInteger(set.exerciseId) &&
    typeof set.exerciseName === "string" &&
    typeof set.weightKg === "number" &&
    Number.isInteger(set.reps) &&
    Number.isInteger(set.setNumber)
  );
}
