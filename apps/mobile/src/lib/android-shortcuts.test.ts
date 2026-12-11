import assert from "node:assert/strict";
import test from "node:test";

import { ANDROID_SHORTCUTS, hrefForShortcut } from "./android-shortcuts.ts";

test("launcher shortcuts use the three ironmacro sheets", () => {
  assert.deepEqual(
    ANDROID_SHORTCUTS.map((shortcut) => [shortcut.label, shortcut.url, shortcut.href]),
    [
      ["Log Workout Set", "ironmacro://quick-log/set", "/quick-log/set"],
      ["Scan Food Barcode", "ironmacro://fuel/barcode", "/fuel/barcode"],
      ["Daily Supplements", "ironmacro://fuel/supplements", "/fuel/supplements"],
    ],
  );
});

test("a cold-start intent opens that sheet and ignores other links", () => {
  assert.equal(hrefForShortcut("ironmacro://quick-log/set"), "/quick-log/set");
  assert.equal(hrefForShortcut("ironmacro://fuel/barcode/"), "/fuel/barcode");
  assert.equal(hrefForShortcut("ironmacro://fuel/supplements?source=launcher"), "/fuel/supplements");
  assert.equal(hrefForShortcut("ironmacro://auth/callback"), null);
  assert.equal(hrefForShortcut(null), null);
});
