import assert from "node:assert/strict";
import test from "node:test";

import {
  addCustomExercise,
  customExercisesProfileWrite,
  dropCustomExerciseLog,
  missingCustomExerciseSets,
  parseCustomExerciseDraft,
  readCustomExercises,
  recordCustomExerciseLog,
  stampCustomExercises,
} from "../src/custom-exercises.ts";
import { weeklyMuscleVolume, type HeatmapSet } from "../src/muscle-heat.ts";
import { weeklyVolumeLandmarks } from "../src/volume-landmarks.ts";

const today = new Date(2026, 11, 9);

test("a custom movement requires muscle percentages that total 100", () => {
  const incline = parseCustomExerciseDraft({
    name: "  Incline squeeze press ",
    equipment: "dumbbell",
    shares: [
      { muscleId: "upper-chest", percent: 70 },
      { muscleId: "front-delts", percent: 30 },
    ],
  });
  assert.equal(incline.ok, true);
  if (!incline.ok) return;
  assert.equal(incline.value.name, "Incline squeeze press");
  assert.deepEqual(
    incline.value.shares.map((share) => share.percent),
    [70, 30],
  );

  const short = parseCustomExerciseDraft({
    name: "Incline squeeze press",
    equipment: "dumbbell",
    shares: [
      { muscleId: "upper-chest", percent: 70 },
      { muscleId: "front-delts", percent: 20 },
    ],
  });
  assert.equal(short.ok, false);
  if (short.ok) return;
  assert.match(short.message, /100%/);
});

test("custom weights split heatmap volume and weekly set counts", () => {
  const created = addCustomExercise([], {
    name: "Incline squeeze press",
    equipment: "dumbbell",
    shares: [
      { muscleId: "upper-chest", percent: 70 },
      { muscleId: "front-delts", percent: 30 },
    ],
  }, "cx_test");
  assert.ok(!("message" in created));
  if ("message" in created) return;
  const exercise = created.exercises[0]!;
  const logged = recordCustomExerciseLog(created.exercises, exercise.localId, {
    performedOn: "2026-12-09",
    weightKg: 100,
    reps: 8,
    setKind: "working",
  });
  const sets = missingCustomExerciseSets([], logged);
  const heat = weeklyMuscleVolume(sets, today);
  const landmarks = weeklyVolumeLandmarks(sets, today);
  assert.equal(heat.total, 800);
  assert.equal(heat.regions.find((region) => region.id === "chest")?.volume, 560);
  assert.equal(heat.regions.find((region) => region.id === "deltoids")?.volume, 240);
  assert.equal(heat.regions.find((region) => region.id === "triceps")?.volume, 0);
  assert.equal(landmarks.muscles.find((muscle) => muscle.id === "chest")?.sets, 0.7);
  assert.equal(landmarks.muscles.find((muscle) => muscle.id === "deltoids")?.sets, 0.3);
});

test("a set already on the device is not counted again from the saved log", () => {
  const created = addCustomExercise([], {
    name: "Incline squeeze press",
    equipment: "barbell",
    shares: [
      { muscleId: "upper-chest", percent: 70 },
      { muscleId: "front-delts", percent: 30 },
    ],
  }, "cx_test");
  if ("message" in created) throw new Error(created.message);
  const exercise = created.exercises[0]!;
  const logged = recordCustomExerciseLog(created.exercises, exercise.localId, {
    performedOn: "2026-12-09",
    weightKg: 40,
    reps: 10,
    setKind: "working",
  });
  const onDevice: HeatmapSet[] = stampCustomExercises(
    [
      {
        performedOn: "2026-12-09",
        weightKg: 40,
        reps: 10,
        setKind: "working",
        muscles: [],
        exerciseId: exercise.localId,
      },
    ],
    logged,
  );
  assert.equal(missingCustomExerciseSets(onDevice, logged).length, 0);
  const heat = weeklyMuscleVolume(onDevice, today);
  assert.equal(heat.regions.find((region) => region.id === "chest")?.volume, 280);
  assert.equal(heat.regions.find((region) => region.id === "deltoids")?.volume, 120);

  const removed = dropCustomExerciseLog(logged, exercise.localId, logged[0]!.logs[0]!);
  assert.equal(removed[0]?.logs.length, 0);
});

test("custom exercises round-trip through profile preferences", () => {
  const created = addCustomExercise([], {
    name: "Cable fly",
    equipment: "cable",
    shares: [{ muscleId: "mid-chest", percent: 100 }],
  }, "cx_fly");
  if ("message" in created) throw new Error(created.message);
  const preferences = customExercisesProfileWrite({ theme: "dark" }, created.exercises);
  assert.equal(preferences.theme, "dark");
  const stored = readCustomExercises(preferences);
  assert.equal(stored.length, 1);
  assert.equal(stored[0]?.localId, -1);
  assert.equal(stored[0]?.shares[0]?.muscleId, "mid-chest");
  assert.equal(readCustomExercises({ customExercises: [{ name: "broken" }] }).length, 0);
});
