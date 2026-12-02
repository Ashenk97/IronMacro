/** Mirrors the Next.js Cmd+K command registry labels and destinations. */

import type { Href } from "expo-router";

export const QUICK_ACTIONS = [
  {
    id: "log-workout-set",
    label: "Log Workout Set",
    keywords: "set commit perform workout",
  },
  {
    id: "start-rest",
    label: "Start 90s Rest Timer",
    keywords: "rest timer ninety",
  },
  {
    id: "toggle-daily-supplements",
    label: "Toggle Daily Supplements",
    keywords: "stack vitamins check",
  },
] as const;

export const NAV_ACTIONS: {
  id: string;
  label: string;
  href: Href;
  keywords: string;
}[] = [
  {
    id: "nav-batch-prep",
    label: "Batch Prep Grid",
    href: "/macros",
    keywords: "meal prep jars shopping list",
  },
  {
    id: "nav-heatmap",
    label: "Muscle Heatmap",
    href: "/workout",
    keywords: "volume training analytics muscles",
  },
  {
    id: "nav-1rm",
    label: "1RM Matrix",
    href: "/workout",
    keywords: "barbell loader plates one rep max",
  },
  {
    id: "nav-grocery",
    label: "Smart Grocery",
    href: "/grocery" as Href,
    keywords: "aisle checklist pantry shopping",
  },
  {
    id: "nav-search",
    label: "Catalog Search",
    href: "/search",
    keywords: "exercises foods recipes find",
  },
  {
    id: "nav-home",
    label: "Dashboard Home",
    href: "/",
    keywords: "home physique horizon",
  },
];

export type QuickActionId = (typeof QUICK_ACTIONS)[number]["id"];

export function matchesQuery(haystack: string, query: string): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const value = haystack.toLowerCase();
  return terms.every((term) => value.includes(term));
}
