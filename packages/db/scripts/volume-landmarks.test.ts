import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_VOLUME_THRESHOLDS,
  landmarkBarSegments,
  landmarkZone,
  readVolumeLandmarksPreference,
  resolveVolumeThresholds,
  volumeLandmarksProfileWrite,
  weeklyVolumeLandmarks,
  type LandmarkSetSample,
} from "../src/volume-landmarks.ts";

const today = new Date(2026, 10, 14);

function logged(overrides: Partial<LandmarkSetSample> = {}): LandmarkSetSample {
  return {
    performedOn: "2026-11-14",
    setKind: "working",
    muscles: ["Pectorals"],
    ...overrides,
  };
}

function many(count: number, sample: LandmarkSetSample): LandmarkSetSample[] {
  return Array.from({ length: count }, () => ({ ...sample }));
}

test("defaults are MEV 8 / MAV 16 / MRV 22", () => {
  assert.deepEqual(DEFAULT_VOLUME_THRESHOLDS, { mev: 8, mav: 16, mrv: 22 });
  assert.deepEqual(resolveVolumeThresholds({}, "chest"), DEFAULT_VOLUME_THRESHOLDS);
});

test("profiles.preferences.volumeLandmarks overrides per muscle", () => {
  const preferences = volumeLandmarksProfileWrite(
    { theme: "dark" },
    { defaults: { mav: 18 }, byMuscle: { chest: { mrv: 28 } } },
  );
  assert.equal(preferences.theme, "dark");
  assert.deepEqual(resolveVolumeThresholds(preferences, "chest"), { mev: 8, mav: 18, mrv: 28 });
  assert.deepEqual(resolveVolumeThresholds(preferences, "biceps"), { mev: 8, mav: 18, mrv: 22 });
  const stored = readVolumeLandmarksPreference(preferences);
  assert.equal(stored.defaults?.mav, 18);
  assert.equal(stored.byMuscle?.chest?.mrv, 28);
});

test("counts completed working sets over a rolling 7-day window by target muscle", () => {
  const result = weeklyVolumeLandmarks(
    [
      ...many(5, logged()),
      ...many(3, logged({ muscles: ["Triceps"] })),
      logged({ setKind: "warmup" }),
      logged({ performedOn: "2026-11-07", muscles: ["Pectorals"] }),
      ...many(4, logged({ performedOn: "2026-11-10", muscles: ["Quads"] })),
    ],
    today,
  );

  assert.equal(result.start, "2026-11-08");
  assert.equal(result.end, "2026-11-14");
  assert.equal(result.priorStart, "2026-11-01");
  assert.equal(result.priorEnd, "2026-11-07");
  const chest = result.muscles.find((muscle) => muscle.id === "chest");
  const triceps = result.muscles.find((muscle) => muscle.id === "triceps");
  const quads = result.muscles.find((muscle) => muscle.id === "quadriceps");
  assert.equal(chest?.sets, 5);
  assert.equal(chest?.priorSets, 1);
  assert.equal(triceps?.sets, 3);
  assert.equal(quads?.sets, 4);
  assert.equal(chest?.zone, "under");
});

test("productive zone stays between MEV and MAV; overreach past MRV", () => {
  assert.equal(landmarkZone(7, DEFAULT_VOLUME_THRESHOLDS), "under");
  assert.equal(landmarkZone(8, DEFAULT_VOLUME_THRESHOLDS), "productive");
  assert.equal(landmarkZone(16, DEFAULT_VOLUME_THRESHOLDS), "productive");
  assert.equal(landmarkZone(17, DEFAULT_VOLUME_THRESHOLDS), "high");
  assert.equal(landmarkZone(23, DEFAULT_VOLUME_THRESHOLDS), "overreach");

  const result = weeklyVolumeLandmarks(many(23, logged()), today);
  const chest = result.muscles.find((muscle) => muscle.id === "chest");
  assert.equal(chest?.zone, "overreach");
  assert.equal(chest?.aboveMrv, true);
  assert.ok((chest?.overreachTip ?? 0) > 0);
});

test("DELOAD DUE when three or more muscles stay above MRV for two consecutive weeks", () => {
  const current = many(23, logged());
  const priorChest = many(23, logged({ performedOn: "2026-11-05", muscles: ["Pectorals"] }));
  const priorBack = many(23, logged({ performedOn: "2026-11-04", muscles: ["Lats"] }));
  const priorQuads = many(23, logged({ performedOn: "2026-11-03", muscles: ["Quads"] }));
  const currentBack = many(23, logged({ muscles: ["Lats"] }));
  const currentQuads = many(23, logged({ muscles: ["Quads"] }));

  const quiet = weeklyVolumeLandmarks([...current, ...priorChest], today);
  assert.equal(quiet.deloadDue, false);

  const loud = weeklyVolumeLandmarks(
    [...current, ...currentBack, ...currentQuads, ...priorChest, ...priorBack, ...priorQuads],
    today,
  );
  assert.ok(loud.overreachCount >= 3);
  assert.equal(loud.deloadDue, true);
});

test("bar segments mark MEV MAV MRV along the razor-thin track", () => {
  const segments = landmarkBarSegments(DEFAULT_VOLUME_THRESHOLDS);
  assert.ok(segments.mev < segments.mav);
  assert.ok(segments.mav < segments.mrv);
  assert.ok(segments.mrv < 1);
});
