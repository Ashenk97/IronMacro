import { hashSeed, round } from "./seed.ts";

export type SplitName = "PUSH" | "PULL" | "LEGS" | "REST";

export interface SplitExercise {
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
}

export interface SplitDay {
  week: number;
  weekday: "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
  split: SplitName;
  exercises: SplitExercise[];
}

export interface HypertrophyBlock {
  seed: string;
  weeks: SplitDay[][];
  notes: string;
}

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;
const PATTERN: readonly SplitName[] = ["PUSH", "PULL", "LEGS", "PUSH", "PULL", "LEGS", "REST"];

const TEMPLATES: Record<Exclude<SplitName, "REST">, readonly { name: string; reps: number; bias: number }[]> = {
  PUSH: [
    { name: "Barbell Bench Press", reps: 8, bias: 1 },
    { name: "Overhead Press", reps: 8, bias: 0.55 },
    { name: "Incline Dumbbell Press", reps: 10, bias: 0.35 },
  ],
  PULL: [
    { name: "Bent-over Row", reps: 8, bias: 0.8 },
    { name: "Lat Pulldown", reps: 10, bias: 0.6 },
    { name: "Face Pull", reps: 12, bias: 0.2 },
  ],
  LEGS: [
    { name: "Back Squat", reps: 8, bias: 1.2 },
    { name: "Romanian Deadlift", reps: 8, bias: 1 },
    { name: "Leg Press", reps: 12, bias: 1.6 },
  ],
};

/**
 * Twelve training weeks, Monday through Sunday.
 * Load starts from the seed and adds 2.5 kg on the main lift each week.
 */
export function createHypertrophySplit(seed: string, testRunId?: string): HypertrophyBlock {
  const base = 40 + (hashSeed(`split:${seed}`) % 21);
  const weeks = Array.from({ length: 12 }, (_, weekIndex) => {
    const week = weekIndex + 1;
    return PATTERN.map((split, dayIndex) => {
      const weekday = WEEKDAYS[dayIndex] ?? "MON";
      if (split === "REST") return { week, weekday, split, exercises: [] };
      return {
        week,
        weekday,
        split,
        exercises: TEMPLATES[split].map((exercise) => ({
          name: exercise.name,
          sets: 3,
          reps: exercise.reps,
          weightKg: round(base * exercise.bias + (week - 1) * 2.5, 2),
        })),
      };
    });
  });

  return {
    seed,
    weeks,
    notes: testRunId ? `qa:${testRunId}` : `qa:split:${seed}`,
  };
}
