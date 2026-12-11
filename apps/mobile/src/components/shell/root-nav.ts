/** Primary Expo Router tabs. The center + control is an action, not a route. */
export const PRIMARY_TABS = [
  { name: "index", label: "Command" },
  { name: "workout", label: "Train" },
  { name: "macros", label: "Fuel" },
  { name: "profile", label: "Profile" },
] as const;

export type PrimaryTabName = (typeof PRIMARY_TABS)[number]["name"];

export const QUICK_LOG_ACTIONS = [
  { id: "log-set", label: "Log Set" },
  { id: "log-meal", label: "Log Meal" },
  { id: "check-supplements", label: "Check Supplements" },
  { id: "start-rest", label: "Start Rest Timer" },
] as const;

export type QuickLogActionId = (typeof QUICK_LOG_ACTIONS)[number]["id"];

export function splitPrimaryTabs<T extends { name: string }>(routes: readonly T[]): [T[], T[]] {
  const byName = new Map(routes.map((route) => [route.name, route]));
  const ordered = PRIMARY_TABS.map((tab) => byName.get(tab.name)).filter((route): route is T => route != null);
  const midpoint = Math.ceil(ordered.length / 2);
  return [ordered.slice(0, midpoint), ordered.slice(midpoint)];
}
