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

export function localDateISO(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
