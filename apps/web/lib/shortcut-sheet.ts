export const QUICK_LOG_EVENT = "ironmacro:quick-log";
export const REST_TIMER_EVENT = "ironmacro:rest-timer";

export const DASHBOARD_SHORTCUTS = [
  { keys: "⌘K", action: "Command Palette" },
  { keys: "L", action: "Quick Log Drawer" },
  { keys: "T", action: "Start Rest Timer" },
  { keys: "1–5", action: "Switch Time Horizon" },
  { keys: "Esc", action: "Close Modal" },
] as const;

export interface ShortcutKey {
  key: string;
  code?: string;
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  repeat?: boolean;
  target: EventTarget | null;
}

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const node = target as { tagName?: string; isContentEditable?: boolean };
  const tag = typeof node.tagName === "string" ? node.tagName.toUpperCase() : "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return node.isContentEditable === true;
}

function hasCommandModifier(event: ShortcutKey): boolean {
  return event.metaKey || event.ctrlKey || event.altKey;
}

/** `?` is Shift + / on a US keyboard. Either reported form opens the sheet. */
export function isCheatSheetToggle(event: ShortcutKey): boolean {
  if (event.repeat || hasCommandModifier(event)) return false;
  if (isTextEntryTarget(event.target)) return false;
  if (event.key === "?") return true;
  return event.shiftKey && (event.key === "/" || event.code === "Slash");
}

export function horizonIndexFromKey(key: string): number | null {
  if (key.length !== 1 || key < "1" || key > "5") return null;
  return Number(key) - 1;
}

export function dashboardHotkey(
  event: ShortcutKey,
): { id: "quick-log" } | { id: "rest-timer" } | { id: "horizon"; index: number } | null {
  if (event.repeat || event.shiftKey || hasCommandModifier(event)) return null;
  if (isTextEntryTarget(event.target)) return null;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === "l") return { id: "quick-log" };
  if (key === "t") return { id: "rest-timer" };
  const index = horizonIndexFromKey(event.key);
  if (index == null) return null;
  return { id: "horizon", index };
}
