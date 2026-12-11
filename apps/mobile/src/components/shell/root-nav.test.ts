import assert from "node:assert/strict";
import test from "node:test";

import { PRIMARY_TABS, QUICK_LOG_ACTIONS, splitPrimaryTabs } from "./root-nav.ts";

test("the root shell has four primary tabs around a center action", () => {
  assert.deepEqual(
    PRIMARY_TABS.map((tab) => tab.label),
    ["Command", "Train", "Fuel", "Profile"],
  );
  assert.equal(
    PRIMARY_TABS.some((tab) => tab.name === "search" || tab.name === "grocery"),
    false,
  );
});

test("quick log offers set, meal, supplements, and rest", () => {
  assert.deepEqual(
    QUICK_LOG_ACTIONS.map((action) => action.label),
    ["Log Set", "Log Meal", "Check Supplements", "Start Rest Timer"],
  );
});

test("the center action sits between the second and third tabs", () => {
  const routes = [
    { name: "grocery" },
    { name: "profile" },
    { name: "index" },
    { name: "macros" },
    { name: "workout" },
  ];
  const [left, right] = splitPrimaryTabs(routes);
  assert.deepEqual(
    left.map((route) => route.name),
    ["index", "workout"],
  );
  assert.deepEqual(
    right.map((route) => route.name),
    ["macros", "profile"],
  );
});
