export const ANDROID_SHORTCUTS = [
  {
    id: "log-workout-set",
    label: "Log Workout Set",
    url: "ironmacro://quick-log/set",
    href: "/quick-log/set",
  },
  {
    id: "scan-food-barcode",
    label: "Scan Food Barcode",
    url: "ironmacro://fuel/barcode",
    href: "/fuel/barcode",
  },
  {
    id: "daily-supplements",
    label: "Daily Supplements",
    url: "ironmacro://fuel/supplements",
    href: "/fuel/supplements",
  },
] as const;

export type ShortcutHref = (typeof ANDROID_SHORTCUTS)[number]["href"];

/** Maps a launcher VIEW intent onto the Expo Router screen that opens the sheet. */
export function hrefForShortcut(url: string | null | undefined): ShortcutHref | null {
  if (!url) return null;
  const normalized = url.trim().replace(/\/$/, "").split("?")[0]?.split("#")[0] ?? "";
  const match = ANDROID_SHORTCUTS.find((shortcut) => normalized === shortcut.url);
  return match?.href ?? null;
}
