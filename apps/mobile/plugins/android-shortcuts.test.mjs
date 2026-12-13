import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { ACCENT, CANVAS, writeShortcutResources } from "./android-shortcuts.js";

const shortcuts = [
  { id: "log-workout-set", shortLabel: "Log Workout Set", url: "ironmacro://quick-log/set", icon: "shortcut_set" },
  { id: "scan-food-barcode", shortLabel: "Scan Food Barcode", url: "ironmacro://fuel/barcode", icon: "shortcut_barcode" },
  { id: "daily-supplements", shortLabel: "Daily Supplements", url: "ironmacro://fuel/supplements", icon: "shortcut_supplements" },
];

test("shortcut resources are black and electric-blue adaptive vectors", () => {
  const res = mkdtempSync(path.join(tmpdir(), "ironmacro-shortcuts-"));
  try {
    writeShortcutResources(res, shortcuts);
    const colors = readFileSync(path.join(res, "values/shortcut_colors.xml"), "utf8");
    assert.match(colors, new RegExp(CANVAS));
    assert.match(colors, new RegExp(ACCENT));
    assert.equal(CANVAS, "#000000");
    assert.equal(ACCENT, "#3B82F6");

    const manifest = readFileSync(path.join(res, "xml/shortcuts.xml"), "utf8");
    assert.match(manifest, /android:data="ironmacro:\/\/quick-log\/set"/);
    assert.match(manifest, /android:data="ironmacro:\/\/fuel\/barcode"/);
    assert.match(manifest, /android:data="ironmacro:\/\/fuel\/supplements"/);

    const icon = readFileSync(path.join(res, "drawable-v26/shortcut_set.xml"), "utf8");
    assert.match(icon, /<adaptive-icon/);
    const fallback = readFileSync(path.join(res, "drawable/shortcut_set.xml"), "utf8");
    assert.match(fallback, /<vector/);
    assert.match(icon, /shortcut_canvas/);
    assert.match(icon, /shortcut_set_mono/);
    const foreground = readFileSync(path.join(res, "drawable/shortcut_barcode_fg.xml"), "utf8");
    assert.match(foreground, /@color\/shortcut_accent/);
  } finally {
    rmSync(res, { recursive: true, force: true });
  }
});
