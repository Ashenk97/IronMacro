export const DEFAULT_MACRO_TARGETS = {
  calories: 2200,
  protein: 160,
  carbs: 220,
  fat: 70,
} as const;

export const MACRO_COLORS = {
  protein: "#0f766e",
  carbs: "#d97706",
  fat: "#7c3aed",
} as const;

export interface MacroMeal {
  id: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MacroTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MacroRing {
  consumed: number;
  target: number;
  /** Consumed divided by the target. Can pass 1 when the day is over the target. */
  ratio: number;
  /** Ratio clamped to the ring, from 0 through 1. */
  fill: number;
}

export interface DailyMacros {
  calories: MacroRing;
  protein: MacroRing;
  carbs: MacroRing;
  fat: MacroRing;
}

const EMPTY_TOTALS = { calories: 0, protein: 0, carbs: 0, fat: 0 };

export function sumConsumedMeals(
  meals: readonly MacroMeal[],
  consumedIds: ReadonlySet<number>,
): MacroTargets {
  return meals.reduce<MacroTargets>((total, meal) => {
    if (!consumedIds.has(meal.id)) return total;
    return {
      calories: total.calories + amount(meal.calories),
      protein: total.protein + amount(meal.protein),
      carbs: total.carbs + amount(meal.carbs),
      fat: total.fat + amount(meal.fat),
    };
  }, EMPTY_TOTALS);
}

export function dailyMacros(
  meals: readonly MacroMeal[],
  consumedIds: ReadonlySet<number>,
  targets: MacroTargets = DEFAULT_MACRO_TARGETS,
): DailyMacros {
  const consumed = sumConsumedMeals(meals, consumedIds);
  return {
    calories: macroRing(consumed.calories, targets.calories),
    protein: macroRing(consumed.protein, targets.protein),
    carbs: macroRing(consumed.carbs, targets.carbs),
    fat: macroRing(consumed.fat, targets.fat),
  };
}

export function macroRing(consumed: number, target: number): MacroRing {
  const safeConsumed = amount(consumed);
  const safeTarget = amount(target);
  const ratio = safeTarget === 0 ? 0 : safeConsumed / safeTarget;
  return {
    consumed: safeConsumed,
    target: safeTarget,
    ratio,
    fill: Math.min(1, Math.max(0, ratio)),
  };
}

export function formatMacro(value: number): string {
  const rounded = Math.round(amount(value) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function amount(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}
