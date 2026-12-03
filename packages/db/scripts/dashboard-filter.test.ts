import assert from "node:assert/strict";
import test from "node:test";

import {
  horizonWindow,
  isMuscleFilterRelated,
  muscleFilterLabel,
  TIME_HORIZONS,
} from "../src/dashboard-filter.ts";

test("time horizons cover 7D through ALL", () => {
  assert.deepEqual([...TIME_HORIZONS], ["7d", "30d", "90d", "1y", "all"]);
  const today = new Date(2026, 10, 15);
  assert.equal(horizonWindow("7d", today).dayCount, 7);
  assert.equal(horizonWindow("7d", today).start, "2026-11-09");
  assert.equal(horizonWindow("30d", today).weekCount, 5);
  assert.equal(horizonWindow("all", today).start, null);
});

test("muscle filter related widgets and labels", () => {
  assert.equal(isMuscleFilterRelated("volume-trend"), true);
  assert.equal(isMuscleFilterRelated("macro-rings"), false);
  assert.equal(isMuscleFilterRelated("consistency-matrix"), false);
  assert.equal(isMuscleFilterRelated("correlation-canvas"), false);
  assert.equal(muscleFilterLabel("quadriceps"), "QUADRICEPS");
  assert.equal(muscleFilterLabel("upper-back"), "UPPER BACK");
});
