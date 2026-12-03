import assert from "node:assert/strict";
import test from "node:test";

import {
  DASHBOARD_SHORTCUTS,
  dashboardHotkey,
  horizonIndexFromKey,
  isCheatSheetToggle,
  isTextEntryTarget,
  type ShortcutKey,
} from "./shortcut-sheet.ts";

function key(partial: Partial<ShortcutKey> & Pick<ShortcutKey, "key">): ShortcutKey {
  return {
    shiftKey: false,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    repeat: false,
    target: null,
    ...partial,
  };
}

test("the sheet lists the dashboard hotkeys in order", () => {
  assert.deepEqual(
    DASHBOARD_SHORTCUTS.map((row) => [row.keys, row.action]),
    [
      ["⌘K", "Command Palette"],
      ["L", "Quick Log Drawer"],
      ["T", "Start Rest Timer"],
      ["1–5", "Switch Time Horizon"],
      ["Esc", "Close Modal"],
    ],
  );
});

test("shift-slash opens the sheet only outside a text field", () => {
  assert.equal(isCheatSheetToggle(key({ key: "?" })), true);
  assert.equal(isCheatSheetToggle(key({ key: "/", shiftKey: true, code: "Slash" })), true);
  assert.equal(isCheatSheetToggle(key({ key: "/" })), false);
  assert.equal(isCheatSheetToggle(key({ key: "?", metaKey: true })), false);
  assert.equal(isCheatSheetToggle(key({ key: "?", repeat: true })), false);
  assert.equal(isCheatSheetToggle(key({ key: "?", target: { tagName: "INPUT" } as EventTarget })), false);
  assert.equal(isCheatSheetToggle(key({ key: "?", target: { tagName: "TEXTAREA" } as EventTarget })), false);
  assert.equal(
    isCheatSheetToggle(key({ key: "?", target: { tagName: "DIV", isContentEditable: true } as EventTarget })),
    false,
  );
  assert.equal(isTextEntryTarget({ tagName: "SELECT" } as EventTarget), true);
  assert.equal(isTextEntryTarget(null), false);
});

test("letter and digit hotkeys map to quick log, rest, and horizons 1 through 5", () => {
  assert.deepEqual(dashboardHotkey(key({ key: "l" })), { id: "quick-log" });
  assert.deepEqual(dashboardHotkey(key({ key: "L" })), { id: "quick-log" });
  assert.deepEqual(dashboardHotkey(key({ key: "t" })), { id: "rest-timer" });
  assert.equal(dashboardHotkey(key({ key: "l", target: { tagName: "INPUT" } as EventTarget })), null);
  assert.equal(dashboardHotkey(key({ key: "t", shiftKey: true })), null);
  assert.equal(horizonIndexFromKey("1"), 0);
  assert.equal(horizonIndexFromKey("5"), 4);
  assert.equal(horizonIndexFromKey("6"), null);
  assert.deepEqual(dashboardHotkey(key({ key: "3" })), { id: "horizon", index: 2 });
  assert.equal(dashboardHotkey(key({ key: "Escape" })), null);
});
