import assert from "node:assert/strict";
import test from "node:test";

import {
  detectPersonalRecords,
  estimatedOneRepMax,
  formatPrBadge,
  setVolume,
} from "../src/personal-records.ts";

test("Epley estimated 1RM matches the textbook formula", () => {
  assert.equal(estimatedOneRepMax(100, 1), 100);
  assert.equal(estimatedOneRepMax(100, 5), 116.67);
});

test("all-time weight PR beats prior heaviest load", () => {
  const result = detectPersonalRecords(
    { weightKg: 110, reps: 3 },
    [
      { weightKg: 100, reps: 5 },
      { weightKg: 105, reps: 2 },
    ],
  );
  assert.equal(result.isPr, true);
  assert.equal(result.prType, "weight");
  assert.equal(result.badge, "PR · WEIGHT");
  assert.ok(result.prTypes.includes("weight"));
});

test("rep PR only compares sets at the exact same weight", () => {
  const result = detectPersonalRecords(
    { weightKg: 100, reps: 8 },
    [
      { weightKg: 100, reps: 6 },
      { weightKg: 120, reps: 12 },
    ],
  );
  assert.equal(result.prTypes.includes("reps"), true);
  assert.equal(formatPrBadge("reps", 8), "PR · 8 REPS");
  assert.equal(result.prTypes.includes("weight"), false);
});

test("set volume PR uses weight × reps", () => {
  assert.equal(setVolume(100, 5), 500);
  const result = detectPersonalRecords(
    { weightKg: 90, reps: 10 },
    [{ weightKg: 100, reps: 5 }],
  );
  assert.ok(result.prTypes.includes("volume"));
});

test("estimated 1RM PR can fire without a raw weight PR", () => {
  const result = detectPersonalRecords(
    { weightKg: 100, reps: 8 },
    [{ weightKg: 110, reps: 1 }],
  );
  assert.equal(result.prTypes.includes("weight"), false);
  assert.ok(result.prTypes.includes("e1rm"));
  assert.equal(result.badge, "PR · 1RM");
});

test("ties are not personal records", () => {
  const result = detectPersonalRecords(
    { weightKg: 100, reps: 5 },
    [{ weightKg: 100, reps: 5 }],
  );
  assert.equal(result.isPr, false);
  assert.equal(result.prType, null);
  assert.equal(result.badge, null);
});

test("first ever set is a weight PR", () => {
  const result = detectPersonalRecords({ weightKg: 60, reps: 8 }, []);
  assert.equal(result.isPr, true);
  assert.equal(result.prType, "weight");
});
