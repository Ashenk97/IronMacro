import assert from "node:assert/strict";
import test from "node:test";

import { RAIL_ITEMS, activeRailId, railLinkCurrent } from "./icon-rail.ts";

test("the rail names the five sections", () => {
  assert.deepEqual(
    RAIL_ITEMS.map((item) => [item.label, item.hint]),
    [
      ["Command", "Bento Dashboard"],
      ["Train", "Workout Logger & 12-Week Programs"],
      ["Fuel", "Batch Prep Grid, Meals & Grocery List"],
      ["Physique", "Body Measurements & Heatmap"],
      ["Settings", "Profile, Tutorials & Export"],
    ],
  );
});

test("active section follows the route", () => {
  assert.equal(activeRailId("/", ""), "command");
  assert.equal(activeRailId("/workout", ""), "train");
  assert.equal(activeRailId("/analytics", "programs"), "train");
  assert.equal(activeRailId("/dashboard", ""), "fuel");
  assert.equal(activeRailId("/grocery", ""), "fuel");
  assert.equal(activeRailId("/", "physique"), "physique");
  assert.equal(activeRailId("/analytics", ""), "physique");
  assert.equal(activeRailId("/analytics", "heatmap"), "physique");
  assert.equal(activeRailId("/", "tutorials"), "settings");
  assert.equal(activeRailId("/onboarding", ""), "settings");
  assert.equal(activeRailId("/workout", "telemetry-export"), "settings");
});

test("a hashed link is current only on that section", () => {
  assert.equal(railLinkCurrent("/analytics#programs", "/analytics", "programs"), true);
  assert.equal(railLinkCurrent("/analytics#heatmap", "/analytics", "programs"), false);
  assert.equal(railLinkCurrent("/", "/", ""), true);
  assert.equal(railLinkCurrent("/", "/", "physique"), false);
});
