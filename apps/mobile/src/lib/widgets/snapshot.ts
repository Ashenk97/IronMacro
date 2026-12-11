const SPLIT_DAYS = ["PUSH", "PULL", "LEGS", "PUSH", "PULL", "LEGS", "REST"] as const;
const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

export type TrainingDay = "PUSH" | "PULL" | "LEGS";

export interface ScheduledSplit {
  weekday: (typeof WEEKDAYS)[number];
  day: TrainingDay;
  week: 1 | 2 | 3 | 4;
  label: string;
  weekLabel: string;
}

export interface MacroFigures {
  protein: string;
  calories: string;
}

export function remainingAmount(consumed: number, target: number): number {
  if (!Number.isFinite(consumed) || !Number.isFinite(target)) return 0;
  return Math.max(0, target - consumed);
}

export function formatRemaining(value: number): string {
  return String(Math.max(0, Math.round(Number.isFinite(value) ? value : 0)));
}

export function remainingMacros(
  meals: readonly { id: number; calories: number; protein: number }[],
  consumedIds: ReadonlySet<number>,
  targets: { calories: number; protein: number },
): MacroFigures {
  let calories = 0;
  let protein = 0;
  for (const meal of meals) {
    if (!consumedIds.has(meal.id)) continue;
    calories += Number.isFinite(meal.calories) ? meal.calories : 0;
    protein += Number.isFinite(meal.protein) ? meal.protein : 0;
  }
  return {
    protein: formatRemaining(remainingAmount(protein, targets.protein)),
    calories: formatRemaining(remainingAmount(calories, targets.calories)),
  };
}

export function formatSupplementStatus(taken: number, total: number): string {
  const safeTotal = Math.max(0, Math.round(Number.isFinite(total) ? total : 0));
  const safeTaken = Math.max(0, Math.min(safeTotal, Math.round(Number.isFinite(taken) ? taken : 0)));
  return `${safeTaken}/${safeTotal} TAKEN`;
}

export function countTaken(slugs: readonly string[], stack: readonly string[]): number {
  const allowed = new Set(stack);
  const taken = new Set<string>();
  for (const slug of slugs) {
    if (allowed.has(slug)) taken.add(slug);
  }
  return taken.size;
}

/** The next training day after today. Sunday is rest, so Saturday rolls to Monday. */
export function nextScheduledSplit(today = new Date()): ScheduledSplit {
  for (let offset = 1; offset <= 7; offset += 1) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const index = (date.getDay() + 6) % 7;
    const day = SPLIT_DAYS[index];
    if (!day || day === "REST") continue;
    const weekday = WEEKDAYS[index] ?? "MON";
    const week = (((isoWeek(date) - 1) % 4) + 1) as 1 | 2 | 3 | 4;
    return {
      weekday,
      day,
      week,
      label: `${weekday} · ${day}`,
      weekLabel: `WEEK ${week}`,
    };
  }
  return { weekday: "MON", day: "PUSH", week: 1, label: "MON · PUSH", weekLabel: "WEEK 1" };
}

function isoWeek(date: Date): number {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}
