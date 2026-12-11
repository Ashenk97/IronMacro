import type { HeatmapSet, MuscleContribution } from "./muscle-heat.ts";

export const CUSTOM_EXERCISES_PREFERENCE_KEY = "customExercises";

export const CUSTOM_MUSCLE_TARGETS = [
  { id: "upper-chest", label: "Upper Chest" },
  { id: "mid-chest", label: "Mid Chest" },
  { id: "lower-chest", label: "Lower Chest" },
  { id: "front-delts", label: "Front Delts" },
  { id: "side-delts", label: "Side Delts" },
  { id: "rear-delts", label: "Rear Delts" },
  { id: "traps", label: "Traps" },
  { id: "lats", label: "Lats" },
  { id: "upper-back", label: "Upper Back" },
  { id: "rhomboids", label: "Rhomboids" },
  { id: "lower-back", label: "Lower Back" },
  { id: "biceps", label: "Biceps" },
  { id: "triceps", label: "Triceps" },
  { id: "forearms", label: "Forearms" },
  { id: "abs", label: "Abs" },
  { id: "obliques", label: "Obliques" },
  { id: "quads", label: "Quads" },
  { id: "hamstrings", label: "Hamstrings" },
  { id: "glutes", label: "Glutes" },
  { id: "adductors", label: "Adductors" },
  { id: "calves", label: "Calves" },
  { id: "tibialis", label: "Tibialis" },
] as const;

export const CUSTOM_EQUIPMENT = [
  { id: "barbell", label: "Barbell" },
  { id: "dumbbell", label: "Dumbbell" },
  { id: "cable", label: "Cable" },
  { id: "machine", label: "Machine" },
  { id: "bodyweight", label: "Bodyweight" },
  { id: "kettlebell", label: "Kettlebell" },
  { id: "band", label: "Band" },
] as const;

export type CustomMuscleId = (typeof CUSTOM_MUSCLE_TARGETS)[number]["id"];
export type CustomEquipmentId = (typeof CUSTOM_EQUIPMENT)[number]["id"];

const MUSCLE_IDS = new Set<string>(CUSTOM_MUSCLE_TARGETS.map((muscle) => muscle.id));
const EQUIPMENT_IDS = new Set<string>(CUSTOM_EQUIPMENT.map((item) => item.id));
const LOG_LIMIT = 400;

export interface CustomMuscleShare {
  muscleId: CustomMuscleId;
  percent: number;
}

export interface CustomExerciseLog {
  performedOn: string;
  weightKg: number;
  reps: number;
  setKind: string;
}

export interface CustomExercise {
  id: string;
  /** Negative id so a logged set never collides with master_exercises. */
  localId: number;
  name: string;
  equipment: CustomEquipmentId;
  shares: readonly CustomMuscleShare[];
  logs: readonly CustomExerciseLog[];
}

export interface CustomExerciseDraft {
  name: string;
  equipment: string;
  shares: readonly { muscleId: string; percent: number }[];
}

export type CustomExerciseDraftResult =
  | { ok: true; value: { name: string; equipment: CustomEquipmentId; shares: CustomMuscleShare[] } }
  | { ok: false; message: string };

export function customMuscleLabel(id: string): string {
  return CUSTOM_MUSCLE_TARGETS.find((muscle) => muscle.id === id)?.label ?? id;
}

export function customEquipmentLabel(id: string): string {
  return CUSTOM_EQUIPMENT.find((item) => item.id === id)?.label ?? id;
}

export function customExerciseSummary(exercise: CustomExercise): string {
  return exercise.shares.map((share) => `${formatPercent(share.percent)}% ${customMuscleLabel(share.muscleId)}`).join(" · ");
}

export function nextCustomLocalId(exercises: readonly CustomExercise[]): number {
  const ids = exercises.map((exercise) => exercise.localId).filter((id) => id < 0);
  return ids.length === 0 ? -1 : Math.min(...ids) - 1;
}

export function createCustomExerciseId(now = Date.now()): string {
  return `cx_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Name, equipment, and muscle percentages. The shares must total 100. */
export function parseCustomExerciseDraft(draft: CustomExerciseDraft): CustomExerciseDraftResult {
  const name = draft.name.replace(/\s+/g, " ").trim();
  if (name.length < 1 || name.length > 60) {
    return { ok: false, message: "Name the movement in 60 characters or fewer." };
  }
  if (!EQUIPMENT_IDS.has(draft.equipment)) {
    return { ok: false, message: "Choose an equipment category." };
  }
  if (draft.shares.length < 1) {
    return { ok: false, message: "Add at least one muscle." };
  }
  const seen = new Set<string>();
  const shares: CustomMuscleShare[] = [];
  for (const share of draft.shares) {
    if (!MUSCLE_IDS.has(share.muscleId)) {
      return { ok: false, message: "Choose a muscle for every row." };
    }
    if (seen.has(share.muscleId)) {
      return { ok: false, message: "Each muscle can only be listed once." };
    }
    seen.add(share.muscleId);
    const percent = round1(share.percent);
    if (!Number.isFinite(share.percent) || percent <= 0 || percent > 100) {
      return { ok: false, message: "Each muscle needs a percentage between 0 and 100." };
    }
    shares.push({ muscleId: share.muscleId as CustomMuscleId, percent });
  }
  const total = round1(shares.reduce((sum, share) => sum + share.percent, 0));
  if (total !== 100) {
    return { ok: false, message: `Muscle percentages total ${formatPercent(total)}%. They need to total 100%.` };
  }
  return { ok: true, value: { name, equipment: draft.equipment as CustomEquipmentId, shares } };
}

export function addCustomExercise(
  exercises: readonly CustomExercise[],
  draft: CustomExerciseDraft,
  id = createCustomExerciseId(),
): { exercises: CustomExercise[] } | { message: string } {
  const parsed = parseCustomExerciseDraft(draft);
  if (!parsed.ok) return { message: parsed.message };
  const nameKey = parsed.value.name.toLowerCase();
  if (exercises.some((exercise) => exercise.name.toLowerCase() === nameKey)) {
    return { message: "You already have a custom exercise with that name." };
  }
  const next: CustomExercise = {
    id,
    localId: nextCustomLocalId(exercises),
    name: parsed.value.name,
    equipment: parsed.value.equipment,
    shares: parsed.value.shares,
    logs: [],
  };
  return { exercises: [...exercises, next] };
}

export function removeCustomExercise(exercises: readonly CustomExercise[], id: string): CustomExercise[] {
  return exercises.filter((exercise) => exercise.id !== id);
}

export function recordCustomExerciseLog(
  exercises: readonly CustomExercise[],
  localId: number,
  log: CustomExerciseLog,
): CustomExercise[] {
  const entry = normalizeLog(log);
  if (!entry) return [...exercises];
  return exercises.map((exercise) => {
    if (exercise.localId !== localId) return exercise;
    return { ...exercise, logs: [...exercise.logs, entry].slice(-LOG_LIMIT) };
  });
}

export function dropCustomExerciseLog(
  exercises: readonly CustomExercise[],
  localId: number,
  log: CustomExerciseLog,
): CustomExercise[] {
  const key = logKey(log);
  return exercises.map((exercise) => {
    if (exercise.localId !== localId) return exercise;
    let index = -1;
    for (let position = exercise.logs.length - 1; position >= 0; position -= 1) {
      if (logKey(exercise.logs[position]!) === key) {
        index = position;
        break;
      }
    }
    if (index < 0) return exercise;
    return { ...exercise, logs: exercise.logs.filter((_, position) => position !== index) };
  });
}

export function readCustomExercises(preferences: unknown): CustomExercise[] {
  const root = preferenceObject(preferences);
  const raw = root[CUSTOM_EXERCISES_PREFERENCE_KEY];
  if (!Array.isArray(raw)) return [];
  const exercises: CustomExercise[] = [];
  const names = new Set<string>();
  const ids = new Set<number>();
  for (const value of raw) {
    const exercise = normalizeExercise(value);
    if (!exercise) continue;
    const nameKey = exercise.name.toLowerCase();
    if (names.has(nameKey) || ids.has(exercise.localId)) continue;
    names.add(nameKey);
    ids.add(exercise.localId);
    exercises.push(exercise);
  }
  return exercises;
}

export function customExercisesProfileWrite(
  existingPreferences: unknown,
  exercises: readonly CustomExercise[],
): Record<string, unknown> {
  const preferences = preferenceObject(existingPreferences);
  preferences[CUSTOM_EXERCISES_PREFERENCE_KEY] = exercises.map(serializeExercise);
  return preferences;
}

export function sharesToContributions(exercise: CustomExercise): MuscleContribution[] {
  return exercise.shares.map((share) => ({ muscle: share.muscleId, percent: share.percent }));
}

export function stampCustomExercises<T extends HeatmapSet>(
  sets: readonly T[],
  exercises: readonly CustomExercise[],
): T[] {
  if (exercises.length === 0) return [...sets];
  const byId = new Map(exercises.map((exercise) => [exercise.localId, exercise]));
  return sets.map((set) => {
    if (set.exerciseId == null) return set;
    const exercise = byId.get(set.exerciseId);
    if (!exercise) return set;
    return {
      ...set,
      exerciseName: exercise.name,
      muscles: exercise.shares.map((share) => customMuscleLabel(share.muscleId)),
      contributions: sharesToContributions(exercise),
    };
  });
}

/**
 * Logged custom sets that are not already in `sets` (matched by exercise, day, weight, reps, and kind).
 * Call this after `stampCustomExercises` so on-device rows consume their saved logs once.
 */
export function missingCustomExerciseSets(
  sets: readonly HeatmapSet[],
  exercises: readonly CustomExercise[],
): HeatmapSet[] {
  const available = new Map<string, number>();
  for (const set of sets) {
    if (set.exerciseId == null || set.exerciseId >= 0) continue;
    const key = volumeKey(set.exerciseId, set);
    available.set(key, (available.get(key) ?? 0) + 1);
  }
  const extra: HeatmapSet[] = [];
  for (const exercise of exercises) {
    for (const log of exercise.logs) {
      const key = volumeKey(exercise.localId, log);
      const left = available.get(key) ?? 0;
      if (left > 0) {
        available.set(key, left - 1);
        continue;
      }
      extra.push({
        performedOn: log.performedOn,
        weightKg: log.weightKg,
        reps: log.reps,
        setKind: log.setKind,
        muscles: exercise.shares.map((share) => customMuscleLabel(share.muscleId)),
        contributions: sharesToContributions(exercise),
        exerciseId: exercise.localId,
        exerciseName: exercise.name,
      });
    }
  }
  return extra;
}

function serializeExercise(exercise: CustomExercise): Record<string, unknown> {
  return {
    id: exercise.id,
    localId: exercise.localId,
    name: exercise.name,
    equipment: exercise.equipment,
    shares: exercise.shares.map((share) => ({ muscleId: share.muscleId, percent: share.percent })),
    logs: exercise.logs.map((log) => ({
      performedOn: log.performedOn,
      weightKg: log.weightKg,
      reps: log.reps,
      setKind: log.setKind,
    })),
  };
}

function normalizeExercise(value: unknown): CustomExercise | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id.trim() : "";
  const localId = Number(row.localId);
  const name = typeof row.name === "string" ? row.name.replace(/\s+/g, " ").trim() : "";
  const equipment = typeof row.equipment === "string" ? row.equipment : "";
  if (!id || !Number.isInteger(localId) || localId >= 0 || name.length < 1 || name.length > 60) return null;
  if (!EQUIPMENT_IDS.has(equipment)) return null;
  if (!Array.isArray(row.shares)) return null;
  const parsed = parseCustomExerciseDraft({
    name,
    equipment,
    shares: row.shares.map((share) => {
      const item = share && typeof share === "object" ? (share as Record<string, unknown>) : {};
      return { muscleId: String(item.muscleId ?? ""), percent: Number(item.percent) };
    }),
  });
  if (!parsed.ok || parsed.value.name.toLowerCase() !== name.toLowerCase()) return null;
  const logs = Array.isArray(row.logs) ? row.logs.map(normalizeLog).filter((log): log is CustomExerciseLog => log != null) : [];
  return {
    id,
    localId,
    name: parsed.value.name,
    equipment: parsed.value.equipment,
    shares: parsed.value.shares,
    logs: logs.slice(-LOG_LIMIT),
  };
}

function normalizeLog(value: unknown): CustomExerciseLog | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const performedOn = typeof row.performedOn === "string" ? row.performedOn : "";
  const weightKg = Number(row.weightKg);
  const reps = Number(row.reps);
  const setKind = typeof row.setKind === "string" && row.setKind.trim() ? row.setKind : "working";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(performedOn)) return null;
  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 9999) return null;
  if (!Number.isInteger(reps) || reps < 1 || reps > 1000) return null;
  return { performedOn, weightKg, reps, setKind };
}

function volumeKey(localId: number, log: { performedOn: string; weightKg: number; reps: number; setKind: string }): string {
  return `${localId}|${log.performedOn}|${log.weightKg}|${log.reps}|${log.setKind}`;
}

function logKey(log: CustomExerciseLog): string {
  return `${log.performedOn}|${log.weightKg}|${log.reps}|${log.setKind}`;
}

function formatPercent(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function preferenceObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}
