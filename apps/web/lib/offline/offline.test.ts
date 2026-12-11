import assert from "node:assert/strict";
import test from "node:test";

import { matchCachedFoods } from "./food-match.ts";
import { emptyQueue, enqueueInQueue, isRetryableOffline, shouldHoldQueue } from "./mutations.ts";

test("later supplement toggles replace the queued one for the same day", () => {
  const first = enqueueInQueue(emptyQueue(), { kind: "supplement-taken", slug: "creatine", day: "2026-12-09", taken: true }, "t1");
  const second = enqueueInQueue(first, { kind: "supplement-taken", slug: "creatine", day: "2026-12-09", taken: false }, "t2");
  const other = enqueueInQueue(second, { kind: "supplement-taken", slug: "creatine", day: "2026-12-10", taken: true }, "t3");
  assert.equal(other.items.length, 2);
  assert.equal(other.items[0]?.mutation.kind === "supplement-taken" && other.items[0].mutation.taken, false);
  assert.equal(other.items[1]?.mutation.kind === "supplement-taken" && other.items[1].mutation.day, "2026-12-10");
});

test("workout sets stay in log order", () => {
  const queue = enqueueInQueue(
    enqueueInQueue(emptyQueue(), { kind: "workout-set", input: set(1) }, "t1"),
    { kind: "workout-set", input: set(2) },
    "t2",
  );
  assert.deepEqual(
    queue.items.map((item) => (item.mutation.kind === "workout-set" ? item.mutation.input.setNumber : 0)),
    [1, 2],
  );
});

test("default stack saves collapse to the latest list", () => {
  const queue = enqueueInQueue(
    enqueueInQueue(emptyQueue(), { kind: "supplement-defaults", slugs: ["creatine"] }, "t1"),
    { kind: "supplement-defaults", slugs: ["creatine", "fish-oil"] },
    "t2",
  );
  assert.equal(queue.items.length, 1);
  assert.deepEqual(queue.items[0]?.mutation.kind === "supplement-defaults" ? queue.items[0].mutation.slugs : [], [
    "creatine",
    "fish-oil",
  ]);
});

test("starter template imports collapse to one row and keep both choices", () => {
  const splitOnly = enqueueInQueue(emptyQueue(), { kind: "starter-templates", split: true, recipe: false }, "t1");
  const both = enqueueInQueue(splitOnly, { kind: "starter-templates", split: false, recipe: true }, "t2");
  assert.equal(both.items.length, 1);
  const queued = both.items[0]?.mutation;
  assert.equal(queued?.kind, "starter-templates");
  if (queued?.kind !== "starter-templates") return;
  assert.equal(queued.split, true);
  assert.equal(queued.recipe, true);
});

test("a clean slate replaces a queued starter import, and a later import replaces the purge", () => {
  const imported = enqueueInQueue(emptyQueue(), { kind: "starter-templates", split: true, recipe: true }, "t1");
  const purged = enqueueInQueue(imported, { kind: "starter-purge" }, "t2");
  assert.equal(purged.items.length, 1);
  assert.equal(purged.items[0]?.mutation.kind, "starter-purge");
  const again = enqueueInQueue(purged, { kind: "starter-templates", split: true, recipe: false }, "t3");
  assert.equal(again.items.length, 1);
  assert.equal(again.items[0]?.mutation.kind, "starter-templates");
});

test("network failures retry and sign-in waits, while catalog errors do not", () => {
  assert.equal(isRetryableOffline(new TypeError("Failed to fetch"), true), true);
  assert.equal(isRetryableOffline(new Error("Sign in to save this day."), true), false);
  assert.equal(shouldHoldQueue(new Error("Sign in to sync workout sets."), true), true);
  assert.equal(shouldHoldQueue(new Error("Creatine is not in the supplement catalog yet."), true), false);
  assert.equal(isRetryableOffline(new Error("Could not load this day."), false), true);
});

test("cached foods match every search term", () => {
  const foods = [
    { name: "Rolled oats", brand: null },
    { name: "Greek yogurt", brand: "Fage" },
    { name: "Oat milk", brand: "Oatly" },
  ];
  assert.deepEqual(
    matchCachedFoods(foods, "oat", 8).map((food) => food.name),
    ["Rolled oats", "Oat milk"],
  );
  assert.deepEqual(
    matchCachedFoods(foods, "fage yogurt", 8).map((food) => food.name),
    ["Greek yogurt"],
  );
  assert.deepEqual(matchCachedFoods(foods, "   ", 8), []);
});

function set(setNumber: number) {
  return {
    exerciseId: 4,
    exerciseName: "Bench press",
    weightKg: 100,
    reps: 5,
    setKind: "working" as const,
    setNumber,
  };
}
