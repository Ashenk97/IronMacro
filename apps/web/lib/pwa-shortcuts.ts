export const PWA_SHORTCUTS = [
  {
    action: "quick-log",
    name: "+ Quick Log Set",
    short_name: "Quick Log",
    description: "Log a working set.",
    url: "/?action=quick-log",
    targetId: null,
  },
  {
    action: "batch-prep",
    name: "Batch Prep Grid",
    short_name: "Batch Prep",
    description: "Scale a batch into jars.",
    url: "/dashboard?action=batch-prep",
    targetId: "batch-prep-grid",
  },
  {
    action: "one-rm",
    name: "1RM Matrix",
    short_name: "1RM",
    description: "Load a target weight on the bar.",
    url: "/loader?action=one-rm",
    targetId: "barbell-target",
  },
] as const;

export type PwaShortcutAction = (typeof PWA_SHORTCUTS)[number]["action"];

export function shortcutForAction(action: string | null | undefined) {
  if (!action) return null;
  return PWA_SHORTCUTS.find((shortcut) => shortcut.action === action) ?? null;
}

export function shortcutPath(url: string): string {
  return url.split("?")[0] || "/";
}
