import assert from "node:assert/strict";
import test from "node:test";

import {
  muscleTotals,
  overloadComparison,
  rollingAverage,
  setVolume,
  toChartSeries,
  volumeWindow,
  weekChange,
  weeklyVolume,
  type VolumeSet,
} from "./weekly-volume.ts";

const today = new Date(2026, 10, 9);

test("one working set is reps times weight, counted once in the week total", () => {
  const weeks = weeklyVolume(
    [
      setOn("2026-11-09", 100, 8, "working", ["chest", "Chest", " triceps "]),
      setOn("2026-11-09", 60, 10, "warmup", ["chest"]),
      setOn("2026-11-09", 40, 12, "dropset", ["chest"]),
    ],
    today,
  );

  assert.equal(weeks.length, 12);
  assert.equal(weeks[0]?.weekStart, "2026-08-24");
  assert.equal(weeks[11]?.weekStart, "2026-11-09");
  assert.equal(weeks[11]?.label, "Nov 9");
  assert.equal(weeks[11]?.total, 1280);
  assert.equal(weeks[11]?.byMuscle.chest, 1280);
  assert.equal(weeks[11]?.byMuscle.triceps, 800);
  assert.equal(setVolume(100, 8), 800);
});

test("sunday stays in the monday week and the prior sunday is outside the window", () => {
  const weeks = weeklyVolume(
    [
      setOn("2026-08-23", 100, 5, "working", ["back"]),
      setOn("2026-08-30", 50, 10, "working", ["back"]),
      setOn("2026-08-31", 20, 10, "amrap", ["back"]),
    ],
    today,
  );

  assert.equal(weeks[0]?.total, 500);
  assert.equal(weeks[1]?.weekStart, "2026-08-31");
  assert.equal(weeks[1]?.total, 200);
  assert.equal(volumeWindow(today).start, "2026-08-24");
  assert.equal(volumeWindow(today).end, "2026-11-15");
});

test("the rolling average is a full four-week mean and tracks the selected muscle", () => {
  const weeks = weeklyVolume(
    [
      setOn("2026-08-24", 100, 1, "working", ["quadriceps"]),
      setOn("2026-08-31", 200, 1, "working", ["quadriceps"]),
      setOn("2026-09-07", 300, 1, "working", ["quadriceps", "glutes"]),
      setOn("2026-09-14", 400, 1, "working", ["glutes"]),
    ],
    today,
  );
  const points = toChartSeries(weeks, "quadriceps");

  assert.deepEqual(
    points.slice(0, 4).map((point) => point.average),
    [null, null, null, 150],
  );
  assert.equal(points[2]?.volume, 300);
  assert.equal(toChartSeries(weeks, null)[3]?.volume, 400);
  assert.equal(toChartSeries(weeks, null)[3]?.average, 250);
  assert.deepEqual(muscleTotals(weeks).map((muscle) => muscle.name), ["glutes", "quadriceps"]);
  assert.deepEqual(rollingAverage([100, 200, 300, 400, 0], 4), [null, null, null, 250, 225]);
});

test("the latest four-week block is compared with the block four weeks earlier", () => {
  const points = toChartSeries(
    weeklyVolume(
      [
        setOn("2026-09-21", 100, 1, "working", ["chest"]),
        setOn("2026-09-28", 100, 1, "working", ["chest"]),
        setOn("2026-10-05", 100, 1, "working", ["chest"]),
        setOn("2026-10-12", 100, 1, "working", ["chest"]),
        setOn("2026-10-19", 200, 1, "working", ["chest"]),
        setOn("2026-10-26", 200, 1, "working", ["chest"]),
        setOn("2026-11-02", 200, 1, "working", ["chest"]),
        setOn("2026-11-09", 200, 1, "working", ["chest"]),
      ],
      today,
    ),
    null,
  );
  const trend = overloadComparison(points);
  assert.equal(trend?.prior, 100);
  assert.equal(trend?.latest, 200);
  assert.equal(trend?.difference, 100);
  assert.deepEqual(weekChange(200, 100), { difference: 100, percent: 100 });
  assert.deepEqual(weekChange(50, 0), { difference: 50, percent: null });
});

function setOn(
  performedOn: string,
  weightKg: number,
  reps: number,
  setKind: string,
  muscles: string[],
): VolumeSet {
  return { performedOn, weightKg, reps, setKind, muscles };
}
