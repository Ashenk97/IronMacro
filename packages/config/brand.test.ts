import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { brand, documentTitle } from "./brand.ts";

describe("Iron Macro brand", () => {
  it("uses the display name in titles", () => {
    assert.equal(brand.name, "Iron Macro");
    assert.equal(brand.monogram, "IM");
    assert.equal(documentTitle("Workout log"), "Workout log · Iron Macro");
  });

  it("locks the OLED palette and the single accent", () => {
    assert.deepEqual(brand.color, {
      canvas: "#000000",
      surface: "#0A0A0A",
      hairline: "#1A1A1A",
      hairlineStrong: "#27272A",
      accent: "#3B82F6",
    });
    assert.equal(brand.type.ui, "Plus Jakarta Sans");
    assert.equal(brand.type.figures, "JetBrains Mono");
    assert.equal(brand.type.figureFeature, "tabular-nums");
  });

  it("draws the monogram as two interlocking 1.5px plate hexagons", () => {
    const paths = brand.logo.monogram.match(/<path /g) ?? [];
    assert.equal(paths.length, 5);
    assert.match(brand.logo.monogram, /stroke-width="1.5"/);
    assert.match(brand.logo.monogram, /<mask id="iron-macro-monogram"/);
    assert.doesNotMatch(brand.logo.monogram, /IRON MACRO/);
  });

  it("pairs the same plates with the wordmark", () => {
    assert.match(brand.logo.wordmark, /stroke-width="1.5"/);
    assert.match(brand.logo.wordmark, /IRON MACRO/);
    assert.match(brand.logo.wordmark, /Plus Jakarta Sans/);
    assert.match(brand.logo.wordmark, /<mask id="iron-macro-wordmark"/);
  });

  it("names the Android app and the web manifest from the brand", () => {
    const app = JSON.parse(readFileSync(new URL("../../apps/mobile/app.json", import.meta.url), "utf8")) as {
      expo: { name: string; android: { package: string }; plugins: unknown[] };
    };
    assert.equal(app.expo.name, brand.name);
    assert.equal(app.expo.android.package, "com.ironmacro.app");
    const camera = JSON.stringify(app.expo.plugins);
    assert.match(camera, new RegExp(brand.name));
    const manifest = JSON.parse(
      readFileSync(new URL("../../apps/web/public/manifest.webmanifest", import.meta.url), "utf8"),
    ) as { name: string; short_name: string };
    const layout = readFileSync(new URL("../../apps/web/app/layout.tsx", import.meta.url), "utf8");
    assert.equal(manifest.name, brand.name);
    assert.equal(manifest.short_name, brand.shortName);
    assert.match(layout, /brand\.name/);
    assert.match(layout, /\/manifest\.webmanifest/);
  });
});
