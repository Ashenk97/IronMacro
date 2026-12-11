import assert from "node:assert/strict";
import test from "node:test";

import { DELETE_CONFIRMATION, USER_PURGE_TABLES, confirmationMatches } from "./purge.ts";

test("the confirmation phrase is exact", () => {
  assert.equal(DELETE_CONFIRMATION, "DELETE IRON MACRO");
  assert.equal(confirmationMatches("  DELETE IRON MACRO  "), true);
  assert.equal(confirmationMatches("delete iron macro"), false);
  assert.equal(confirmationMatches("DELETE IRON MACRO please"), false);
  assert.equal(confirmationMatches(null), false);
});

test("purge order covers owner tables and leaves the catalog", () => {
  const names = USER_PURGE_TABLES.map((entry) => entry.table);
  assert.deepEqual(names.slice(0, 2), ["workout_sets", "workout_logs"]);
  assert.equal(names.at(-1), "profiles");
  for (const required of [
    "workout_sets",
    "workout_logs",
    "meal_logs",
    "daily_supplements",
    "user_recipes",
    "body_measurements",
    "profiles",
  ]) {
    assert.ok(names.includes(required), required);
  }
  assert.equal(names.includes("master_foods"), false);
  assert.equal(names.includes("master_exercises"), false);
  assert.equal(names.includes("master_supplements"), false);
  const profiles = USER_PURGE_TABLES.find((entry) => entry.table === "profiles");
  assert.equal(profiles?.column, "id");
});
