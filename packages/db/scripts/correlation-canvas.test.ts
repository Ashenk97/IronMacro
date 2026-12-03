import assert from "node:assert/strict";
import test from "node:test";

import { buildCorrelationSeries, correlationQueryRange } from "../src/correlation-canvas.ts";

test("the canvas is 90 days and the queries look back for volume and the EMA", () => {
  const range = correlationQueryRange("2026-12-03");
  assert.equal(range.end, "2026-12-03");
  assert.equal(range.visibleStart, "2026-09-05");
  assert.equal(range.volumeStart, "2026-08-30");
  assert.equal(range.weightStart, "2026-08-08");
});

test("calories, rolling tonnage, carried weight, and the 7-day delta share one date", () => {
  const points = buildCorrelationSeries({
    end: "2026-11-10",
    visibleDays: 10,
    days: [
      { date: "2026-11-01", tonnageKg: 1000 },
      { date: "2026-11-09", calories: 1800, tonnageKg: 50 },
      { date: "2026-11-10", calories: 900, tonnageKg: 40 },
      { date: "2026-11-10", calories: 1100, tonnageKg: 60 },
    ],
    weights: [
      { measuredOn: "2026-10-25", bodyweight: 82 },
      { measuredOn: "2026-11-01", bodyweight: 80 },
      { measuredOn: "2026-11-08", bodyweight: 79 },
    ],
  });

  assert.equal(points.length, 10);
  const first = points[0];
  const weighIn = points.find((point) => point.date === "2026-11-08");
  const last = points.at(-1);

  assert.equal(first?.date, "2026-11-01");
  assert.equal(first?.weightKg, 80);
  assert.equal(first?.emaKg, 81.5);
  assert.equal(first?.delta7Kg, -2);
  assert.equal(first?.volumeKg, 1000);

  assert.equal(weighIn?.weightKg, 79);
  assert.equal(weighIn?.emaKg, 80.875);
  assert.equal(weighIn?.delta7Kg, -1);
  assert.equal(weighIn?.volumeKg, 0);

  assert.equal(last?.weightKg, null);
  assert.equal(last?.carriedWeightKg, 79);
  assert.equal(last?.emaKg, 80.875);
  assert.equal(last?.delta7Kg, -1);
  assert.equal(last?.calories, 2000);
  assert.equal(last?.volumeKg, 150);
});

test("a day just inside the volume lookback still counts, and the day before it does not", () => {
  const points = buildCorrelationSeries({
    end: "2026-11-10",
    visibleDays: 3,
    days: [
      { date: "2026-11-03", tonnageKg: 10 },
      { date: "2026-11-04", tonnageKg: 7 },
    ],
  });
  const last = points.at(-1);
  assert.equal(last?.date, "2026-11-10");
  assert.equal(last?.volumeKg, 7);
  assert.equal(last?.emaKg, null);
  assert.equal(last?.delta7Kg, null);
});
