import assert from "node:assert/strict";
import test from "node:test";

import { MUSCLE_FILTERS } from "../src/catalog-filters.ts";
import { BACK_FIGURE, FRONT_FIGURE } from "../src/muscle-figure.ts";
import {
  combineHeatmapSets,
  HEAT_HIGH_COLOR,
  HEAT_IDLE,
  heatFill,
  weeklyMuscleVolume,
  type HeatmapSet,
} from "../src/muscle-heat.ts";

const today = new Date(2026, 10, 9);

function logged(overrides: Partial<HeatmapSet> = {}): HeatmapSet {
  return {
    performedOn: "2026-11-09",
    weightKg: 100,
    reps: 8,
    setKind: "working",
    muscles: ["Pectorals"],
    ...overrides,
  };
}

test("open-source figure has named front and back muscle regions", () => {
  assert.equal(FRONT_FIGURE.side, "front");
  assert.equal(FRONT_FIGURE.viewBox, "0 0 724 1448");
  assert.equal(BACK_FIGURE.side, "back");
  assert.equal(BACK_FIGURE.viewBox, "724 0 724 1448");
  assert.ok(FRONT_FIGURE.outline.startsWith("M"));
  assert.ok(BACK_FIGURE.outline.startsWith("M"));
  const front = new Set(FRONT_FIGURE.regions.map((region) => region.id));
  const back = new Set(BACK_FIGURE.regions.map((region) => region.id));
  for (const id of ["chest", "abs", "biceps", "quadriceps", "calves"]) assert.ok(front.has(id), id);
  for (const id of ["upper-back", "lower-back", "gluteal", "hamstring", "triceps"]) assert.ok(back.has(id), id);
  assert.ok(FRONT_FIGURE.regions.every((region) => region.paths.length > 0));
  assert.ok(BACK_FIGURE.regions.every((region) => region.paths.length > 0));
});

test("aggregates the past 7 days onto target muscles and paints yellow to red", () => {
  const heat = weeklyMuscleVolume(
    [
      logged({ muscles: ["Pectorals", "Triceps"] }),
      logged({ weightKg: 40, reps: 12, setKind: "dropset", muscles: ["Chest"] }),
      logged({ weightKg: 60, reps: 5, setKind: "warmup", muscles: ["Chest"] }),
      logged({ performedOn: "2026-11-02", muscles: ["Quads"] }),
      logged({ performedOn: "2026-11-03", weightKg: 20, reps: 5, muscles: ["Lats", "Back"] }),
    ],
    today,
  );

  assert.equal(heat.start, "2026-11-03");
  assert.equal(heat.end, "2026-11-09");
  assert.equal(heat.total, 1380);
  const volume = (id: string) => heat.regions.find((region) => region.id === id);
  assert.equal(volume("chest")?.volume, 1280);
  assert.equal(volume("triceps")?.volume, 800);
  assert.equal(volume("upper-back")?.volume, 100);
  assert.equal(volume("trapezius")?.volume, 100);
  assert.equal(volume("lower-back")?.volume, 100);
  assert.equal(volume("quadriceps")?.volume, 0);
  assert.equal(volume("chest")?.fill, HEAT_HIGH_COLOR);
  assert.equal(volume("quadriceps")?.fill, HEAT_IDLE);
  const split = weeklyMuscleVolume(
    [
      logged({
        muscles: ["Upper Chest", "Front Delts"],
        contributions: [
          { muscle: "upper-chest", percent: 70 },
          { muscle: "front-delts", percent: 30 },
        ],
      }),
    ],
    today,
  );
  assert.equal(split.total, 800);
  assert.equal(split.regions.find((region) => region.id === "chest")?.volume, 560);
  assert.equal(split.regions.find((region) => region.id === "deltoids")?.volume, 240);
  assert.notEqual(volume("triceps")?.fill, HEAT_HIGH_COLOR);
  assert.notEqual(volume("triceps")?.fill, HEAT_IDLE);
  assert.equal(heatFill(0, heat.max), HEAT_IDLE);
});

test("catalog target muscle strings each land on a figure region", () => {
  for (const filter of MUSCLE_FILTERS) {
    for (const name of filter.muscles) {
      const heat = weeklyMuscleVolume([logged({ weightKg: 10, reps: 1, muscles: [name] })], today);
      assert.equal(heat.total, 10, name);
      assert.ok(
        heat.regions.some((region) => region.volume === 10),
        name,
      );
    }
  }
});

test("an empty week stays uncolored", () => {
  const heat = weeklyMuscleVolume([], today);
  assert.equal(heat.total, 0);
  assert.equal(heat.max, 0);
  assert.ok(heat.regions.every((region) => region.volume === 0 && region.fill === HEAT_IDLE));
});

test("synced device sets are not added twice when account logs are loaded", () => {
  const local = [
    {
      performedOn: "2026-11-09",
      weightKg: 100,
      reps: 5,
      remoteId: 4,
      muscles: ["Chest"],
    },
    {
      performedOn: "2026-11-09",
      weightKg: 20,
      reps: 8,
      remoteId: null,
      muscles: ["Biceps"],
    },
  ];
  const remote = [logged({ weightKg: 100, reps: 5, muscles: ["Chest"] })];
  const combined = combineHeatmapSets(local, remote, true);
  const heat = weeklyMuscleVolume(combined, today);
  assert.equal(heat.total, 660);
  assert.equal(heat.regions.find((region) => region.id === "chest")?.volume, 500);
  assert.equal(heat.regions.find((region) => region.id === "biceps")?.volume, 160);

  const deviceOnly = weeklyMuscleVolume(combineHeatmapSets(local, remote, false), today);
  assert.equal(deviceOnly.total, 660);
  assert.equal(deviceOnly.regions.find((region) => region.id === "biceps")?.volume, 160);
});
