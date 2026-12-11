import { describe, expect, it } from "vitest";

import { clampJars, createBatchRecipe, createHypertrophySplit, createProfiles, hashSeed } from "../factories/index.ts";

describe("payload factories", () => {
  it("builds the same multi-jar recipe from the same seed", () => {
    const first = createBatchRecipe("oats-milk-yogurt", 5, "run-a");
    const second = createBatchRecipe("oats-milk-yogurt", 5, "run-a");
    expect(second).toEqual(first);
    expect(first.jars).toBe(5);
    expect(first.lines).toHaveLength(3);
    expect(new Set(first.lines.map((line) => line.food)).size).toBe(3);
    for (const line of first.lines) {
      expect(line.total).toBeCloseTo(line.perJar * first.jars, 2);
    }
    expect(first.perJar.protein).toBeCloseTo(first.batch.protein / first.jars, 2);
    expect(first.notes).toBe("qa:run-a");
    expect(createBatchRecipe("oats-milk-yogurt", 9).jars).toBe(clampJars(9));
  });

  it("plans 12 hypertrophy weeks with Sunday rest and weekly load", () => {
    const block = createHypertrophySplit("push-pull-legs", "run-a");
    expect(block.weeks).toHaveLength(12);
    expect(hashSeed("split:push-pull-legs")).toBe(hashSeed("split:push-pull-legs"));
    for (const week of block.weeks) {
      expect(week.map((day) => day.split)).toEqual(["PUSH", "PULL", "LEGS", "PUSH", "PULL", "LEGS", "REST"]);
      expect(week[6]?.exercises).toEqual([]);
      for (const day of week) {
        for (const exercise of day.exercises) {
          expect(exercise.reps).toBeGreaterThanOrEqual(8);
          expect(exercise.reps).toBeLessThanOrEqual(12);
          expect(exercise.sets).toBe(3);
        }
      }
    }
    const week1Bench = block.weeks[0]?.[0]?.exercises[0]?.weightKg;
    const week12Bench = block.weeks[11]?.[0]?.exercises[0]?.weightKg;
    expect(week12Bench).toBe((week1Bench ?? 0) + 11 * 2.5);
    expect(createHypertrophySplit("push-pull-legs")).toEqual(createHypertrophySplit("push-pull-legs"));
  });

  it("gives each profile in a run a distinct id", () => {
    const profiles = createProfiles("qa_local_0_abc", 2);
    expect(profiles).toHaveLength(2);
    expect(profiles[0]?.id).not.toBe(profiles[1]?.id);
    expect(profiles[0]?.email.endsWith("@qa.ironmacro.test")).toBe(true);
    expect(profiles[1]?.testRunId).toBe("qa_local_0_abc");
    expect(createProfiles("qa_local_0_abc")).toEqual(profiles);
    expect(createProfiles("qa_local_1_def")[0]?.id).not.toBe(profiles[0]?.id);
  });
});
