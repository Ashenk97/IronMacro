import assert from "node:assert/strict";
import test from "node:test";

import {
  aestheticProportions,
  bodyweightEma,
  BODYWEIGHT_EMA_SPAN_DAYS,
  emaAlpha,
  formatMetricDelta,
  limbAsymmetryAlerts,
  LIMB_ASYMMETRY_THRESHOLD,
  physiqueMetricViews,
  relativeLimbDelta,
  sparklinePath,
} from "../src/body-composition.ts";

test("7-day EMA uses α = 2 / (span + 1)", () => {
  assert.equal(BODYWEIGHT_EMA_SPAN_DAYS, 7);
  assert.equal(emaAlpha(7), 0.25);
});

test("bodyweight EMA seeds on the first sample then smooths later days", () => {
  const series = bodyweightEma([
    { measuredOn: "2026-11-10", bodyweight: 80 },
    { measuredOn: "2026-11-12", bodyweight: 82 },
    { measuredOn: "2026-11-11", bodyweight: 84 },
  ]);

  assert.deepEqual(
    series.map((point) => point.measuredOn),
    ["2026-11-10", "2026-11-11", "2026-11-12"],
  );
  assert.equal(series[0]?.ema, 80);
  assert.equal(series[1]?.ema, 0.25 * 84 + 0.75 * 80);
  assert.equal(series[2]?.ema, 0.25 * 82 + 0.75 * series[1]!.ema);
});

test("bodyweight EMA ignores null and non-positive weights", () => {
  const series = bodyweightEma([
    { measuredOn: "2026-11-10", bodyweight: null },
    { measuredOn: "2026-11-11", bodyweight: 0 },
    { measuredOn: "2026-11-12", bodyweight: 79.5 },
  ]);
  assert.equal(series.length, 1);
  assert.equal(series[0]?.bodyweight, 79.5);
  assert.equal(series[0]?.ema, 79.5);
});

test("aesthetic proportions are shoulder/chest over waist", () => {
  const ratios = aestheticProportions({ shoulders: 120, chest: 105, waist: 80 });
  assert.equal(ratios.shoulderToWaist, 1.5);
  assert.equal(ratios.chestToWaist, 1.3125);
});

test("aesthetic proportions stay null when waist or girth is missing", () => {
  assert.deepEqual(aestheticProportions({ shoulders: 120, chest: 105, waist: null }), {
    shoulderToWaist: null,
    chestToWaist: null,
  });
  assert.deepEqual(aestheticProportions({ shoulders: null, chest: null, waist: 80 }), {
    shoulderToWaist: null,
    chestToWaist: null,
  });
});

test("limb asymmetry alerts when left and right diverge by more than 3%", () => {
  assert.equal(LIMB_ASYMMETRY_THRESHOLD, 0.03);
  assert.ok((relativeLimbDelta(40, 42) ?? 0) > 0.03);

  const alerts = limbAsymmetryAlerts({
    leftArm: 40,
    rightArm: 42,
    leftThigh: 58,
    rightThigh: 58.5,
  });

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0]?.limb, "arm");
  assert.equal(alerts[0]?.left, 40);
  assert.equal(alerts[0]?.right, 42);
  assert.ok(alerts[0]!.relativeDelta > 0.03);
});

test("limb asymmetry stays quiet at or below the 3% threshold", () => {
  const alerts = limbAsymmetryAlerts({
    leftArm: 40,
    rightArm: 41,
    leftThigh: 60,
    rightThigh: 61,
  });
  // 1/40.5 ≈ 2.47%, 1/60.5 ≈ 1.65%
  assert.deepEqual(alerts, []);
});

test("limb asymmetry skips pairs when either side is missing", () => {
  assert.deepEqual(
    limbAsymmetryAlerts({
      leftArm: 40,
      rightArm: null,
      leftThigh: null,
      rightThigh: 60,
    }),
    [],
  );
});

test("physique metric views expose latest value, delta, and 30-day series", () => {
  const views = physiqueMetricViews(
    [
      { measuredOn: "2026-10-01", bodyweight: 90, waist: 85 },
      { measuredOn: "2026-11-01", bodyweight: 82, waist: 80 },
      { measuredOn: "2026-11-10", bodyweight: 81, waist: 79 },
      { measuredOn: "2026-11-14", bodyweight: 80.5, waist: 78.5 },
    ],
    30,
    "2026-11-14",
  );

  const weight = views.find((view) => view.key === "bodyweight");
  assert.equal(weight?.value, 80.5);
  assert.equal(weight?.delta, -0.5);
  assert.deepEqual(weight?.series, [82, 81, 80.5]);

  const waist = views.find((view) => view.key === "waist");
  assert.equal(waist?.delta, -0.5);
  assert.equal(formatMetricDelta(waist?.delta ?? null, "CM"), "−0.5 CM");
});

test("sparkline path is a bare polyline without axes", () => {
  const path = sparklinePath([10, 12, 11], 72, 24, 1.5);
  assert.match(path, /^M/);
  assert.doesNotMatch(path, /grid|axis/i);
  assert.equal(sparklinePath([10]), "");
});
