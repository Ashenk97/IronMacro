const SPLIT_DAYS = ["PUSH", "PULL", "LEGS", "PUSH", "PULL", "LEGS", "REST"] as const;

export type SplitDay = (typeof SPLIT_DAYS)[number];

export interface ActiveSplit {
  day: SplitDay;
  week: 1 | 2 | 3 | 4;
}

export interface MacroAverageSnapshot {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  daysWithLogs: number;
}

export interface MealAverageDelta {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  addsDay?: boolean;
  removesDay?: boolean;
}

/** Monday-start push / pull / legs, with Sunday as rest. Week is a 4-week mesocycle. */
export function activeSplit(today = new Date()): ActiveSplit {
  const weekday = (today.getDay() + 6) % 7;
  const day = SPLIT_DAYS[weekday] ?? "REST";
  const week = (((isoWeek(today) - 1) % 4) + 1) as 1 | 2 | 3 | 4;
  return { day, week };
}

export function formatSplit(split: ActiveSplit): string {
  return `${split.day} · WEEK ${split.week}`;
}

export function remaining(consumed: number, target: number): number {
  if (!Number.isFinite(consumed) || !Number.isFinite(target)) return 0;
  return Math.max(0, target - consumed);
}

export function formatBudget(proteinLeft: number, calorieLeft: number): string {
  const protein = Math.max(0, Math.round(finite(proteinLeft)));
  const calories = Math.max(0, Math.round(finite(calorieLeft)));
  return `${protein}G PRO · ${calories} KCAL LEFT`;
}

/**
 * Fold one meal into the horizon average the macro rings already show.
 * The rings spring from the previous fill to this one before the refetch lands.
 */
export function applyMealToAverage(
  current: MacroAverageSnapshot,
  meal: MealAverageDelta,
): MacroAverageSnapshot {
  const days = Math.max(0, Math.round(finite(current.daysWithLogs)));
  let nextDays = days;
  if (meal.addsDay) nextDays = days + 1;
  if (meal.removesDay) nextDays = Math.max(0, days - 1);
  if (nextDays === 0) {
    return { calories: 0, protein: 0, carbs: 0, fat: 0, daysWithLogs: 0 };
  }
  return {
    calories: (finite(current.calories) * days + finite(meal.calories)) / nextDays,
    protein: (finite(current.protein) * days + finite(meal.protein)) / nextDays,
    carbs: (finite(current.carbs) * days + finite(meal.carbs)) / nextDays,
    fat: (finite(current.fat) * days + finite(meal.fat)) / nextDays,
    daysWithLogs: nextDays,
  };
}

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function isoWeek(date: Date): number {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}
