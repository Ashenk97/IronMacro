/**
 * Adaptive TDEE from logged intake and the rolling 7-day bodyweight EMA.
 *
 * Energy balance over the check-in:
 *   true_tdee = average daily logged kcal (14 days)
 *             − (EMA kg this week − EMA kg 7 days earlier) / 7 × 7,700
 *
 * A loss makes the tissue term negative, so expenditure sits above intake.
 * The weekly check-in then moves carbs and fats so intake matches the goal
 * rate. Protein grams stay put.
 */

import { bodyweightEma, type BodyMeasurementSample } from "./body-composition.ts";
import { DEFAULT_MACRO_TARGETS, type MacroTargets } from "./daily-macros.ts";
import { ONBOARDING_CALORIE_FACTOR, type NutritionGoal } from "./onboarding.ts";

/** Kilocalories stored in one kilogram of body tissue. */
export const KCAL_PER_KG_TISSUE = 7700;

/** Inclusive days of logged intake averaged into true TDEE. */
export const TDEE_CALORIE_WINDOW_DAYS = 14;

/** Days between the two EMA anchors. This delta is the weekly rate. */
export const TDEE_EMA_DELTA_DAYS = 7;

/** Weigh-ins loaded before the rate anchor so the EMA is already warm. */
export const TDEE_EMA_WARMUP_DAYS = 28;

/** Logged days required inside the calorie window. */
export const MIN_LOGGED_DAYS = 7;

/** Proposed intake moves in this many kilocalories. */
export const CALORIE_ADJUSTMENT_STEP = 10;

const WEEKLY_CHECK_IN_KEY = "weeklyCheckIn";

export interface CalorieDayLog {
  eatenOn: string;
  calories: number;
}

export interface TrueTdeeInput {
  /** Civil date the window ends on, YYYY-MM-DD. */
  asOf: string;
  weights: readonly Pick<BodyMeasurementSample, "measuredOn" | "bodyweight">[];
  calories: readonly CalorieDayLog[];
}

export type TrueTdeeReason = "ok" | "missing-weight-trend" | "missing-calories";

export interface TrueTdee {
  asOf: string;
  /** First day of the 14-day intake window. */
  calorieStart: string;
  /** EMA anchor, 7 days before `asOf`. */
  rateStart: string;
  /** Mean kcal of days in the window that have logged intake. */
  averageDailyCalories: number | null;
  loggedDays: number;
  /** 7-day EMA carried to `rateStart`. */
  emaStartKg: number | null;
  /** 7-day EMA carried to `asOf`. */
  emaEndKg: number | null;
  /** emaEnd − emaStart. Kilograms per week. */
  weeklyRateKg: number | null;
  /** Signed kcal/day implied by the weekly rate at 7,700 kcal/kg. */
  dailyTissueKcal: number | null;
  /** Dynamic expenditure. Null until the weight trend and intake are both usable. */
  trueTdee: number | null;
  ready: boolean;
  reason: TrueTdeeReason;
}

export interface AdaptiveTdeeQueryRange {
  end: string;
  calorieStart: string;
  rateStart: string;
  weightStart: string;
}

export interface WeeklyCheckIn {
  weekOf: string;
  asOf: string;
  goalKgPerWeek: number;
  tdee: TrueTdee;
  current: MacroTargets;
  proposed: MacroTargets | null;
  /** proposed.calories − current.calories, after the 10 kcal step and the protein floor. */
  calorieDelta: number | null;
  adjustmentLabel: string | null;
}

export type WeeklyCheckInSource = "accept" | "override" | "dismiss";

export interface StoredWeeklyCheckIn {
  weekOf: string;
  source: WeeklyCheckInSource;
  resolvedAt: string;
  trueTdee: number | null;
  weeklyRateKg: number | null;
  targets: MacroTargets | null;
}

export interface WeeklyCheckInDecision {
  weekOf: string;
  source: WeeklyCheckInSource;
  resolvedAt: string;
  trueTdee: number | null;
  weeklyRateKg: number | null;
  /** Required for accept and override. Ignored on dismiss. */
  targets?: MacroTargets | null;
}

export function adaptiveTdeeQueryRange(asOf: string): AdaptiveTdeeQueryRange {
  const end = civilDate(asOf);
  const rateStart = addDays(end, -TDEE_EMA_DELTA_DAYS);
  return {
    end,
    calorieStart: addDays(end, -(TDEE_CALORIE_WINDOW_DAYS - 1)),
    rateStart,
    weightStart: addDays(rateStart, -TDEE_EMA_WARMUP_DAYS),
  };
}

/**
 * true_tdee from the 7-day EMA weight delta and the 14-day intake average.
 * The same inputs always produce the same numbers.
 */
export function computeTrueTdee(input: TrueTdeeInput): TrueTdee {
  const range = adaptiveTdeeQueryRange(input.asOf);
  const intake = averageLoggedCalories(input.calories, range.calorieStart, range.end);
  const trend = emaWeeklyRate(input.weights, range.rateStart, range.end);

  const base: TrueTdee = {
    asOf: range.end,
    calorieStart: range.calorieStart,
    rateStart: range.rateStart,
    averageDailyCalories: intake.average,
    loggedDays: intake.loggedDays,
    emaStartKg: trend.emaStartKg,
    emaEndKg: trend.emaEndKg,
    weeklyRateKg: trend.weeklyRateKg,
    dailyTissueKcal: null,
    trueTdee: null,
    ready: false,
    reason: "missing-weight-trend",
  };

  if (trend.weeklyRateKg == null) return base;

  const dailyTissueKcal = (trend.weeklyRateKg * KCAL_PER_KG_TISSUE) / TDEE_EMA_DELTA_DAYS;
  const withTissue: TrueTdee = { ...base, dailyTissueKcal };

  if (intake.average == null || intake.loggedDays < MIN_LOGGED_DAYS) {
    return { ...withTissue, reason: "missing-calories" };
  }

  return {
    ...withTissue,
    trueTdee: Math.round(intake.average - dailyTissueKcal),
    ready: true,
    reason: "ok",
  };
}

/**
 * Weekly kilograms implied by the onboarding goal.
 * An explicit `goalKgPerWeek` wins. Otherwise the rate is the gap between
 * maintenance and the goal intake (cut −20%, bulk +10%), converted at 7,700 kcal/kg.
 * Maintenance is never inferred from an already-adapted target.
 */
export function goalRateKgPerWeek(input: {
  goalKgPerWeek?: number | null;
  goal?: NutritionGoal | null;
  maintenanceCalories?: number | null;
}): number {
  if (typeof input.goalKgPerWeek === "number" && Number.isFinite(input.goalKgPerWeek)) {
    return input.goalKgPerWeek;
  }
  const maintenance = input.maintenanceCalories;
  if (input.goal == null || maintenance == null || !Number.isFinite(maintenance) || maintenance <= 0) {
    return 0;
  }
  const dailyGap = maintenance * (ONBOARDING_CALORIE_FACTOR[input.goal] - 1);
  return (dailyGap * TDEE_EMA_DELTA_DAYS) / KCAL_PER_KG_TISSUE;
}

/**
 * Hold protein. Put the new calorie target into carbs and fats using their
 * current share of the non-protein calories. A 50/50 split is used when both
 * are zero. Calories never fall below protein × 4.
 */
export function macrosForCalorieTarget(current: MacroTargets, calories: number): MacroTargets {
  const protein = roundGrams(current.protein);
  const proteinKcal = protein * 4;
  const requested = roundKcal(calories);
  const targetCalories = Math.max(requested, proteinKcal);
  const remaining = targetCalories - proteinKcal;
  const carbKcal = nonNegative(current.carbs) * 4;
  const fatKcal = nonNegative(current.fat) * 9;
  const flex = carbKcal + fatKcal;
  const carbShare = flex > 0 ? carbKcal / flex : 0.5;
  const carbs = Math.round((remaining * carbShare) / 4);
  const fat = Math.max(0, Math.round((remaining - carbs * 4) / 9));
  return { calories: targetCalories, protein, carbs, fat };
}

/** Clamp a typed override. Each field is stored as typed; macros are not rebalanced. */
export function manualMacroTargets(input: MacroTargets): MacroTargets {
  return {
    calories: roundKcal(input.calories),
    protein: roundGrams(input.protein),
    carbs: roundGrams(input.carbs),
    fat: roundGrams(input.fat),
  };
}

export function buildWeeklyCheckIn(input: TrueTdeeInput & {
  preferences?: unknown;
  goalKgPerWeek?: number | null;
}): WeeklyCheckIn {
  const tdee = computeTrueTdee(input);
  const plan = readNutritionPlan(input.preferences);
  const goalKgPerWeek = goalRateKgPerWeek({
    goalKgPerWeek: input.goalKgPerWeek,
    goal: plan.goal,
    maintenanceCalories: plan.maintenanceCalories,
  });

  if (!tdee.ready || tdee.trueTdee == null) {
    return {
      weekOf: checkInWeekOf(tdee.asOf),
      asOf: tdee.asOf,
      goalKgPerWeek,
      tdee,
      current: plan.targets,
      proposed: null,
      calorieDelta: null,
      adjustmentLabel: null,
    };
  }

  const rawTarget = tdee.trueTdee + (goalKgPerWeek * KCAL_PER_KG_TISSUE) / TDEE_EMA_DELTA_DAYS;
  const stepped = plan.targets.calories + roundToStep(rawTarget - plan.targets.calories, CALORIE_ADJUSTMENT_STEP);
  const proposed =
    stepped === plan.targets.calories
      ? {
          calories: plan.targets.calories,
          protein: roundGrams(plan.targets.protein),
          carbs: roundGrams(plan.targets.carbs),
          fat: roundGrams(plan.targets.fat),
        }
      : macrosForCalorieTarget(plan.targets, stepped);
  const calorieDelta = proposed.calories - plan.targets.calories;
  return {
    weekOf: checkInWeekOf(tdee.asOf),
    asOf: tdee.asOf,
    goalKgPerWeek,
    tdee,
    current: plan.targets,
    proposed,
    calorieDelta,
    adjustmentLabel: formatAdjustmentLabel(calorieDelta),
  };
}

export function isCheckInSunday(isoDate: string): boolean {
  return utcWeekday(civilDate(isoDate)) === 0;
}

/** Sunday that starts the civil week containing `isoDate`. */
export function checkInWeekOf(isoDate: string): string {
  const date = civilDate(isoDate);
  return addDays(date, -utcWeekday(date));
}

export function shouldSurfaceWeeklyCheckIn(isoDate: string, preferences: unknown): boolean {
  const date = civilDate(isoDate);
  if (!isCheckInSunday(date)) return false;
  const stored = readWeeklyCheckIn(preferences);
  return stored?.weekOf !== date;
}

export function readWeeklyCheckIn(preferences: unknown): StoredWeeklyCheckIn | null {
  const root = preferenceObject(preferences);
  const raw = root[WEEKLY_CHECK_IN_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.weekOf !== "string" || !isCivilDate(record.weekOf)) return null;
  const source = record.source;
  if (source !== "accept" && source !== "override" && source !== "dismiss") return null;
  return {
    weekOf: record.weekOf,
    source,
    resolvedAt: typeof record.resolvedAt === "string" ? record.resolvedAt : "",
    trueTdee: nullableNumber(record.trueTdee),
    weeklyRateKg: nullableNumber(record.weeklyRateKg),
    targets: readTargets(record.targets),
  };
}

export function readCheckInMacros(preferences: unknown): MacroTargets {
  return readNutritionPlan(preferences).targets;
}

/**
 * Merge a Sunday decision into profiles.preferences.
 * Accept and override rewrite onboarding calories and macros. Dismiss only
 * records the week so the card stays down until next Sunday.
 */
export function applyWeeklyCheckIn(
  existingPreferences: unknown,
  decision: WeeklyCheckInDecision,
): Record<string, unknown> {
  const preferences = preferenceObject(existingPreferences);
  const weekOf = civilDate(decision.weekOf);
  const targets =
    decision.source === "dismiss" || decision.targets == null
      ? null
      : manualMacroTargets(decision.targets);

  if (decision.source !== "dismiss") {
    if (targets == null) {
      throw new RangeError("Accept and override need macro targets.");
    }
    const onboarding = nestedRecord(preferences, "onboarding") ?? {};
    preferences.onboarding = {
      ...onboarding,
      targetCalories: targets.calories,
      protein: targets.protein,
      carbs: targets.carbs,
      fat: targets.fat,
    };
  }

  const stored: StoredWeeklyCheckIn = {
    weekOf,
    source: decision.source,
    resolvedAt: decision.resolvedAt,
    trueTdee: nullableNumber(decision.trueTdee),
    weeklyRateKg: nullableNumber(decision.weeklyRateKg),
    targets,
  };
  preferences[WEEKLY_CHECK_IN_KEY] = {
    weekOf: stored.weekOf,
    source: stored.source,
    resolvedAt: stored.resolvedAt,
    trueTdee: stored.trueTdee,
    weeklyRateKg: stored.weeklyRateKg,
    targets: stored.targets,
  };
  return preferences;
}

export function formatWeeklyRateKg(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = roundHalfAway(value, 2);
  if (rounded === 0) return "0.00";
  const sign = rounded > 0 ? "+" : "−";
  return `${sign}${Math.abs(rounded).toFixed(2)}`;
}

export function formatAdjustmentLabel(calorieDelta: number): string {
  if (!Number.isFinite(calorieDelta) || calorieDelta === 0) return "Hold calories";
  const sign = calorieDelta > 0 ? "+" : "−";
  return `${sign}${Math.abs(Math.round(calorieDelta))} kcal from carbs/fats`;
}

export function formatTrueTdee(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return String(Math.round(value));
}

interface NutritionPlan {
  goal: NutritionGoal | null;
  maintenanceCalories: number | null;
  targets: MacroTargets;
}

function readNutritionPlan(preferences: unknown): NutritionPlan {
  const onboarding = nestedRecord(preferences, "onboarding");
  const goal = nutritionGoal(onboarding?.goal);
  const maintenance = onboarding ? positiveNumber(onboarding.maintenanceCalories) : null;
  return {
    goal,
    maintenanceCalories: maintenance,
    targets: {
      calories: positiveNumber(onboarding?.targetCalories) ?? DEFAULT_MACRO_TARGETS.calories,
      protein: positiveNumber(onboarding?.protein) ?? DEFAULT_MACRO_TARGETS.protein,
      carbs: nonNegativeOr(onboarding?.carbs, DEFAULT_MACRO_TARGETS.carbs),
      fat: nonNegativeOr(onboarding?.fat, DEFAULT_MACRO_TARGETS.fat),
    },
  };
}

function emaWeeklyRate(
  weights: readonly Pick<BodyMeasurementSample, "measuredOn" | "bodyweight">[],
  rateStart: string,
  asOf: string,
): { emaStartKg: number | null; emaEndKg: number | null; weeklyRateKg: number | null } {
  const samples = latestWeightByDay(weights, asOf);
  const series = bodyweightEma(samples);
  const anchor = carriedEma(series, rateStart);
  const end = carriedEma(series, asOf);
  if (anchor == null || end == null || end.measuredOn <= rateStart) {
    return {
      emaStartKg: anchor?.ema ?? null,
      emaEndKg: end?.ema ?? null,
      weeklyRateKg: null,
    };
  }
  return {
    emaStartKg: anchor.ema,
    emaEndKg: end.ema,
    weeklyRateKg: end.ema - anchor.ema,
  };
}

function carriedEma(
  series: readonly { measuredOn: string; ema: number }[],
  isoDate: string,
): { measuredOn: string; ema: number } | null {
  let latest: { measuredOn: string; ema: number } | null = null;
  for (const point of series) {
    if (point.measuredOn > isoDate) break;
    latest = point;
  }
  return latest;
}

function latestWeightByDay(
  weights: readonly Pick<BodyMeasurementSample, "measuredOn" | "bodyweight">[],
  asOf: string,
): BodyMeasurementSample[] {
  const byDay = new Map<string, number>();
  for (const sample of weights) {
    if (!isCivilDate(sample.measuredOn) || sample.measuredOn > asOf) continue;
    const bodyweight = positiveNumber(sample.bodyweight);
    if (bodyweight == null) continue;
    byDay.set(sample.measuredOn, bodyweight);
  }
  return [...byDay.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([measuredOn, bodyweight]) => ({ measuredOn, bodyweight }));
}

function averageLoggedCalories(
  logs: readonly CalorieDayLog[],
  start: string,
  end: string,
): { average: number | null; loggedDays: number } {
  const totals = new Map<string, number>();
  for (const log of logs) {
    if (!isCivilDate(log.eatenOn) || log.eatenOn < start || log.eatenOn > end) continue;
    const calories = Number.isFinite(log.calories) && log.calories > 0 ? log.calories : 0;
    totals.set(log.eatenOn, (totals.get(log.eatenOn) ?? 0) + calories);
  }
  let sum = 0;
  let loggedDays = 0;
  for (const total of totals.values()) {
    if (total <= 0) continue;
    sum += total;
    loggedDays += 1;
  }
  if (loggedDays === 0) return { average: null, loggedDays: 0 };
  return { average: sum / loggedDays, loggedDays };
}

function readTargets(value: unknown): MacroTargets | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const calories = nonNegativeNumber(record.calories);
  const protein = nonNegativeNumber(record.protein);
  const carbs = nonNegativeNumber(record.carbs);
  const fat = nonNegativeNumber(record.fat);
  if (calories == null || protein == null || carbs == null || fat == null) return null;
  return { calories, protein, carbs, fat };
}

function nutritionGoal(value: unknown): NutritionGoal | null {
  if (value === "cut" || value === "maintain" || value === "bulk") return value;
  return null;
}

function preferenceObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}

function nestedRecord(value: unknown, key: string): Record<string, unknown> | null {
  const root = preferenceObject(value);
  const child = root[key];
  if (!child || typeof child !== "object" || Array.isArray(child)) return null;
  return { ...(child as Record<string, unknown>) };
}

function positiveNumber(value: unknown): number | null {
  const parsed = numeric(value);
  return parsed != null && parsed > 0 ? parsed : null;
}

function nonNegativeNumber(value: unknown): number | null {
  const parsed = numeric(value);
  return parsed != null && parsed >= 0 ? parsed : null;
}

function nonNegativeOr(value: unknown, fallback: number): number {
  if (value == null) return fallback;
  return nonNegativeNumber(value) ?? fallback;
}

function nullableNumber(value: unknown): number | null {
  const parsed = numeric(value);
  return parsed == null ? null : parsed;
}

function numeric(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function roundKcal(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(20_000, Math.round(value));
}

function roundGrams(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(2_000, Math.round(value));
}

function roundToStep(value: number, step: number): number {
  if (!Number.isFinite(value)) return 0;
  return roundHalfAway(value / step, 0) * step;
}

function roundHalfAway(value: number, places: number): number {
  const scale = 10 ** places;
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * scale)) / scale;
}

function civilDate(isoDate: string): string {
  if (!isCivilDate(isoDate)) {
    throw new RangeError("Check-in dates must be YYYY-MM-DD.");
  }
  return isoDate;
}

function isCivilDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1));
  return date.toISOString().slice(0, 10) === value;
}

function utcWeekday(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1)).getUTCDay();
}

function addDays(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}
