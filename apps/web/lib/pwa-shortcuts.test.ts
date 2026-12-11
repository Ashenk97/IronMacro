import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { PWA_SHORTCUTS, shortcutForAction, shortcutPath } from "./pwa-shortcuts.ts";

test("desktop shortcuts launch the three targets with action query params", () => {
  assert.deepEqual(
    PWA_SHORTCUTS.map((shortcut) => [shortcut.name, shortcut.url]),
    [
      ["+ Quick Log Set", "/?action=quick-log"],
      ["Batch Prep Grid", "/dashboard?action=batch-prep"],
      ["1RM Matrix", "/loader?action=one-rm"],
    ],
  );
  assert.equal(shortcutPath("/?action=quick-log"), "/");
  assert.equal(shortcutForAction("quick-log")?.url, "/?action=quick-log");
  assert.equal(shortcutForAction("unknown"), null);
});

test("the installed web manifest lists those shortcuts", () => {
  const manifest = JSON.parse(readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8")) as {
    name: string;
    shortcuts: { name: string; url: string }[];
  };
  assert.equal(manifest.name, "Iron Macro");
  assert.deepEqual(
    manifest.shortcuts.map((shortcut) => [shortcut.name, shortcut.url]),
    PWA_SHORTCUTS.map((shortcut) => [shortcut.name, shortcut.url]),
  );
});
