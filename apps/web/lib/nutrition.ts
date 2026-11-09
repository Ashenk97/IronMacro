export const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;

export type MealSlot = (typeof MEAL_SLOTS)[number];

export const SUPPLEMENT_STACK = [
  { slug: "multivitamin", name: "Multivitamin", detail: "Daily multi" },
  { slug: "vitamin-d3", name: "Vitamin D3", detail: "D3" },
  { slug: "magnesium", name: "Magnesium", detail: "Mineral" },
  { slug: "fish-oil", name: "Fish oil", detail: "Omega-3" },
  { slug: "ashwagandha", name: "Ashwagandha", detail: "Adaptogen" },
  { slug: "creatine", name: "Creatine", detail: "Daily creatine" },
  { slug: "pre-workout", name: "Pre-workout", detail: "Training days" },
] as const;

export type StackSlug = (typeof SUPPLEMENT_STACK)[number]["slug"];

/** Suggested every-day stack. Pre-workout stays off until the user adds it. */
export const DEFAULT_DAILY_STACK = [
  "multivitamin",
  "vitamin-d3",
  "magnesium",
  "fish-oil",
  "ashwagandha",
  "creatine",
] as const satisfies readonly StackSlug[];

const STACK_SLUGS = new Set<string>(SUPPLEMENT_STACK.map((item) => item.slug));

export function isStackSlug(slug: string): slug is StackSlug {
  return STACK_SLUGS.has(slug);
}

export interface MealEntry {
  id: number;
  mealSlot: MealSlot;
  name: string;
  servings: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function localDateISO(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date(year, month - 1, day));
}

export function applyTakenUpdate(
  current: ReadonlySet<string>,
  slug: string,
  taken: boolean,
): Set<string> {
  const next = new Set(current);
  if (taken) next.add(slug);
  else next.delete(slug);
  return next;
}

export function sumMeals(meals: readonly MealEntry[]): MacroTotals {
  return meals.reduce<MacroTotals>(
    (total, meal) => ({
      calories: total.calories + meal.calories,
      protein: total.protein + meal.protein,
      carbs: total.carbs + meal.carbs,
      fat: total.fat + meal.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

export function scaleNutrient(perServing: number, servings: number): number {
  return Math.round(perServing * servings * 100) / 100;
}

export function formatAmount(value: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value);
}

export function isMealSlot(value: string): value is MealSlot {
  return (MEAL_SLOTS as readonly string[]).includes(value);
}
