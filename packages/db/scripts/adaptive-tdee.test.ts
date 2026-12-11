import assert from "node:assert/strict";
import test from "node:test";

import {
  adaptiveTdeeQueryRange,
  applyWeeklyCheckIn,
  buildWeeklyCheckIn,
  checkInWeekOf,
  computeTrueTdee,
  formatAdjustmentLabel,
  formatWeeklyRateKg,
  goalRateKgPerWeek,
  isCheckInSunday,
  KCAL_PER_KG_TISSUE,
  macrosForCalorieTarget,
  manualMacroTargets,
  MIN_LOGGED_DAYS,
  readWeeklyCheckIn,
  shouldSurfaceWeeklyCheckIn,
  TDEE_CALORIE_WINDOW_DAYS,
  TDEE_EMA_DELTA_DAYS,
} from "../src/adaptive-tdee.ts";

const SUNDAY = "2026-12-13";

test("tissue energy is 7,700 kcal per kg and the windows are 14 and 7 days", () => {
  assert.equal(KCAL_PER_KG_TISSUE, 7700);
  assert.equal(TDEE_CALORIE_WINDOW_DAYS, 14);
  assert.equal(TDEE_EMA_DELTA_DAYS, 7);
  assert.equal(MIN_LOGGED_DAYS, 7);
  assert.deepEqual(adaptiveTdeeQueryRange(SUNDAY), {
    end: SUNDAY,
    calorieStart: "2026-11-30",
    rateStart: "2026-12-06",
    weightStart: "2026-11-08",
  });
});

test("true TDEE equals intake when the 7-day EMA does not move", () => {
  const tdee = computeTrueTdee({
    asOf: SUNDAY,
    weights: [
      { measuredOn: "2026-12-06", bodyweight: 80 },
      { measuredOn: SUNDAY, bodyweight: 80 },
    ],
    calories: logged(SUNDAY, 14, 2500),
  });

  assert.equal(tdee.ready, true);
  assert.equal(tdee.reason, "ok");
  assert.equal(tdee.weeklyRateKg, 0);
  assert.equal(tdee.dailyTissueKcal, 0);
  assert.equal(tdee.averageDailyCalories, 2500);
  assert.equal(tdee.loggedDays, 14);
  assert.equal(tdee.trueTdee, 2500);
});

test("a falling EMA raises true TDEE above the 14-day intake average", () => {
  const tdee = computeTrueTdee({
    asOf: SUNDAY,
    weights: [
      { measuredOn: "2026-12-06", bodyweight: 80 },
      { measuredOn: SUNDAY, bodyweight: 79.5 },
    ],
    calories: logged(SUNDAY, 14, 2000),
  });

  // EMA ends at 0.25 * 79.5 + 0.75 * 80 = 79.875. Delta = −0.125 kg.
  // Tissue = −0.125 * 7700 / 7 = −137.5 kcal/day.
  assert.equal(tdee.emaStartKg, 80);
  assert.equal(tdee.emaEndKg, 79.875);
  assert.equal(tdee.weeklyRateKg, -0.125);
  assert.equal(tdee.dailyTissueKcal, -137.5);
  assert.equal(tdee.trueTdee, 2138);
});

test("intake is the mean of logged days, and days outside the window are ignored", () => {
  const tdee = computeTrueTdee({
    asOf: SUNDAY,
    weights: [
      { measuredOn: "2026-12-01", bodyweight: 80 },
      { measuredOn: "2026-12-10", bodyweight: 82 },
    ],
    calories: [
      ...logged(SUNDAY, 10, 1800),
      { eatenOn: "2026-11-29", calories: 9000 },
      { eatenOn: SUNDAY, calories: 200 },
      { eatenOn: SUNDAY, calories: 0 },
    ],
  });

  // Carried EMA on Dec 6 is still 80. Dec 10 updates it to 80.5.
  assert.equal(tdee.weeklyRateKg, 0.5);
  assert.equal(tdee.loggedDays, 10);
  // The Sunday row is 1800 from the window plus the extra 200.
  const sunday = tdee.averageDailyCalories;
  assert.ok(sunday != null);
  assert.ok(Math.abs(sunday - (1800 * 9 + 2000) / 10) < 1e-9);
  assert.equal(tdee.trueTdee, Math.round(sunday - (0.5 * 7700) / 7));
});

test("the same-day scale reading that arrives last is the one that counts", () => {
  const tdee = computeTrueTdee({
    asOf: SUNDAY,
    weights: [
      { measuredOn: "2026-12-06", bodyweight: 70 },
      { measuredOn: "2026-12-06", bodyweight: 80 },
      { measuredOn: SUNDAY, bodyweight: 80 },
      { measuredOn: "2026-12-20", bodyweight: 60 },
    ],
    calories: logged(SUNDAY, 14, 2200),
  });
  assert.equal(tdee.emaStartKg, 80);
  assert.equal(tdee.weeklyRateKg, 0);
  assert.equal(tdee.trueTdee, 2200);
});

test("true TDEE stays empty until both the weight trend and 7 logged days exist", () => {
  const noTrend = computeTrueTdee({
    asOf: SUNDAY,
    weights: [{ measuredOn: "2026-12-06", bodyweight: 80 }],
    calories: logged(SUNDAY, 14, 2000),
  });
  assert.equal(noTrend.ready, false);
  assert.equal(noTrend.reason, "missing-weight-trend");
  assert.equal(noTrend.trueTdee, null);

  const thinLog = computeTrueTdee({
    asOf: SUNDAY,
    weights: [
      { measuredOn: "2026-12-06", bodyweight: 80 },
      { measuredOn: SUNDAY, bodyweight: 80 },
    ],
    calories: logged(SUNDAY, 6, 2000),
  });
  assert.equal(thinLog.ready, false);
  assert.equal(thinLog.reason, "missing-calories");
  assert.equal(thinLog.loggedDays, 6);
  assert.equal(thinLog.weeklyRateKg, 0);
  assert.equal(thinLog.trueTdee, null);
});

test("Sunday check-in proposes a 10 kcal carb and fat step toward the goal rate", () => {
  const checkIn = buildWeeklyCheckIn({
    asOf: SUNDAY,
    weights: [
      { measuredOn: "2026-12-06", bodyweight: 80 },
      { measuredOn: SUNDAY, bodyweight: 80 },
    ],
    calories: logged(SUNDAY, 14, 2500),
    goalKgPerWeek: -0.5,
    preferences: {
      theme: "dark",
      onboarding: {
        goal: "cut",
        maintenanceCalories: 2500,
        targetCalories: 2100,
        protein: 160,
        carbs: 220,
        fat: 70,
      },
    },
  });

  assert.equal(checkIn.tdee.trueTdee, 2500);
  assert.equal(checkIn.goalKgPerWeek, -0.5);
  assert.equal(checkIn.calorieDelta, -150);
  assert.equal(checkIn.adjustmentLabel, "−150 kcal from carbs/fats");
  assert.deepEqual(checkIn.proposed, {
    calories: 1950,
    protein: 160,
    carbs: 191,
    fat: 61,
  });
});

test("a matched pace keeps the current macros instead of re-splitting them", () => {
  const checkIn = buildWeeklyCheckIn({
    asOf: SUNDAY,
    weights: [
      { measuredOn: "2026-12-06", bodyweight: 80 },
      { measuredOn: SUNDAY, bodyweight: 80 },
    ],
    calories: logged(SUNDAY, 14, 2200),
    goalKgPerWeek: 0,
    preferences: {
      onboarding: { targetCalories: 2200, protein: 160, carbs: 220, fat: 70 },
    },
  });
  assert.equal(checkIn.adjustmentLabel, "Hold calories");
  assert.deepEqual(checkIn.proposed, { calories: 2200, protein: 160, carbs: 220, fat: 70 });
});

test("goal rate follows the onboarding deficit and an explicit rate wins", () => {
  const cut = goalRateKgPerWeek({ goal: "cut", maintenanceCalories: 2500 });
  const bulk = goalRateKgPerWeek({ goal: "bulk", maintenanceCalories: 2500 });
  assert.ok(Math.abs(cut - (-500 * 7) / 7700) < 1e-9);
  assert.equal(goalRateKgPerWeek({ goal: "maintain", maintenanceCalories: 2500 }), 0);
  assert.ok(Math.abs(bulk - (250 * 7) / 7700) < 1e-9);
  assert.equal(
    goalRateKgPerWeek({ goal: "cut", maintenanceCalories: 2500, goalKgPerWeek: -0.25 }),
    -0.25,
  );
  assert.equal(goalRateKgPerWeek({ goal: "cut", maintenanceCalories: null }), 0);
});

test("calorie retarget holds protein and will not undercut protein calories", () => {
  assert.deepEqual(macrosForCalorieTarget({ calories: 2000, protein: 200, carbs: 0, fat: 0 }, 1000), {
    calories: 1000,
    protein: 200,
    carbs: 25,
    fat: 11,
  });
  assert.deepEqual(macrosForCalorieTarget({ calories: 2000, protein: 200, carbs: 100, fat: 40 }, 500), {
    calories: 800,
    protein: 200,
    carbs: 0,
    fat: 0,
  });
});

test("manual overrides clamp junk and do not rebalance macros", () => {
  assert.deepEqual(
    manualMacroTargets({ calories: 99_999, protein: -4, carbs: 12.4, fat: Number.NaN }),
    { calories: 20_000, protein: 0, carbs: 12, fat: 0 },
  );
});

test("the check-in card surfaces on Sunday until that week is resolved", () => {
  assert.equal(isCheckInSunday(SUNDAY), true);
  assert.equal(isCheckInSunday("2026-12-09"), false);
  assert.equal(checkInWeekOf("2026-12-09"), "2026-12-06");
  assert.equal(checkInWeekOf(SUNDAY), SUNDAY);
  assert.equal(shouldSurfaceWeeklyCheckIn(SUNDAY, {}), true);
  assert.equal(shouldSurfaceWeeklyCheckIn("2026-12-09", {}), false);

  const dismissed = applyWeeklyCheckIn(
    { theme: "dark", onboarding: { goal: "cut", maintenanceCalories: 2500, targetCalories: 2100 } },
    {
      weekOf: SUNDAY,
      source: "dismiss",
      resolvedAt: "2026-12-13T08:00:00.000Z",
      trueTdee: null,
      weeklyRateKg: null,
    },
  );
  assert.equal(dismissed.theme, "dark");
  assert.equal((dismissed.onboarding as { targetCalories: number }).targetCalories, 2100);
  assert.equal(shouldSurfaceWeeklyCheckIn(SUNDAY, dismissed), false);
  assert.equal(readWeeklyCheckIn(dismissed)?.source, "dismiss");
});

test("accept writes the proposed macros and leaves the goal rate inputs alone", () => {
  const existing = {
    theme: "dark",
    onboarding: {
      goal: "cut",
      maintenanceCalories: 2500,
      targetCalories: 2100,
      protein: 160,
      carbs: 220,
      fat: 70,
    },
  };
  const next = applyWeeklyCheckIn(existing, {
    weekOf: SUNDAY,
    source: "accept",
    resolvedAt: "2026-12-13T08:00:00.000Z",
    trueTdee: 2500,
    weeklyRateKg: 0,
    targets: { calories: 1950, protein: 160, carbs: 191, fat: 61 },
  });

  assert.equal(existing.onboarding.targetCalories, 2100);
  const onboarding = next.onboarding as {
    goal: string;
    maintenanceCalories: number;
    targetCalories: number;
    protein: number;
    carbs: number;
    fat: number;
  };
  assert.equal(onboarding.goal, "cut");
  assert.equal(onboarding.maintenanceCalories, 2500);
  assert.equal(onboarding.targetCalories, 1950);
  assert.equal(onboarding.carbs, 191);
  assert.equal(onboarding.fat, 61);
  assert.equal(readWeeklyCheckIn(next)?.source, "accept");
  assert.equal(formatWeeklyRateKg(-0.125), "−0.13");
  assert.equal(formatWeeklyRateKg(0), "0.00");
  assert.equal(formatAdjustmentLabel(150), "+150 kcal from carbs/fats");
});

test("check-in dates reject anything that is not a real civil day", () => {
  assert.throws(() => computeTrueTdee({ asOf: "2026-02-31", weights: [], calories: [] }), RangeError);
  assert.throws(
    () =>
      applyWeeklyCheckIn(
        {},
        {
          weekOf: SUNDAY,
          source: "accept",
          resolvedAt: "2026-12-13T08:00:00.000Z",
          trueTdee: 2500,
          weeklyRateKg: 0,
        },
      ),
    RangeError,
  );
});

function logged(end: string, days: number, calories: number): { eatenOn: string; calories: number }[] {
  const rows: { eatenOn: string; calories: number }[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    rows.push({ eatenOn: shift(end, -offset), calories });
  }
  return rows;
}

function shift(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}
