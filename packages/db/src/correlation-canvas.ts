/**
 * Daily correlation of calorie intake, 7-day bodyweight EMA, and rolling
 * weekly lifting tonnage. Each series keeps its own unit; the chart scales
 * them independently and the readout prints the raw values.
 */

import { bodyweightEma, type BodyMeasurementSample } from "./body-composition.ts";

/** Inclusive days drawn on the canvas. */
export const CORRELATION_VISIBLE_DAYS = 90;

/** Trailing window for rolling weekly tonnage, inclusive. */
export const CORRELATION_VOLUME_DAYS = 7;

/** Extra weigh-ins loaded before the window so the EMA is already warm. */
export const CORRELATION_EMA_WARMUP_DAYS = 28;

export interface CorrelationDayLog {
  date: string;
  calories?: number;
  tonnageKg?: number;
}

export interface CorrelationWeightLog {
  measuredOn: string;
  bodyweight: number | null;
}

export interface CorrelationPoint {
  date: string;
  calories: number;
  /** Sum of daily tonnage for the 7 days ending on this date. */
  volumeKg: number;
  /** Scale weight logged on this date, otherwise null. */
  weightKg: number | null;
  /** Latest scale weight on or before this date. */
  carriedWeightKg: number | null;
  /** Latest 7-day EMA on or before this date. */
  emaKg: number | null;
  /** Carried weight minus the carried weight 7 days earlier. */
  delta7Kg: number | null;
}

export interface CorrelationQueryRange {
  end: string;
  visibleStart: string;
  volumeStart: string;
  weightStart: string;
}

export function correlationQueryRange(
  end: string,
  visibleDays: number = CORRELATION_VISIBLE_DAYS,
): CorrelationQueryRange {
  const count = positiveDayCount(visibleDays);
  const visibleStart = addDays(end, -(count - 1));
  return {
    end,
    visibleStart,
    volumeStart: addDays(visibleStart, -(CORRELATION_VOLUME_DAYS - 1)),
    weightStart: addDays(visibleStart, -CORRELATION_EMA_WARMUP_DAYS),
  };
}

export function buildCorrelationSeries(input: {
  end: string;
  visibleDays?: number;
  days?: readonly CorrelationDayLog[];
  weights?: readonly CorrelationWeightLog[];
}): CorrelationPoint[] {
  const range = correlationQueryRange(input.end, input.visibleDays);
  const dates = eachDate(range.visibleStart, range.end);
  const calories = new Map<string, number>();
  const tonnage = new Map<string, number>();

  for (const day of input.days ?? []) {
    calories.set(day.date, (calories.get(day.date) ?? 0) + finite(day.calories));
    tonnage.set(day.date, (tonnage.get(day.date) ?? 0) + finite(day.tonnageKg));
  }

  const samples: BodyMeasurementSample[] = (input.weights ?? []).map((weight) => ({
    measuredOn: weight.measuredOn,
    bodyweight: weight.bodyweight,
  }));
  const ema = bodyweightEma(samples);
  const measured = new Map<string, number>();
  for (const point of ema) measured.set(point.measuredOn, point.bodyweight);

  let emaCursor = 0;
  let weightCursor = 0;
  let priorCursor = 0;
  let latestEma: number | null = null;
  let latestWeight: number | null = null;
  let priorWeight: number | null = null;

  const points: CorrelationPoint[] = dates.map((date) => {
    while (emaCursor < ema.length && ema[emaCursor]!.measuredOn <= date) {
      latestEma = ema[emaCursor]!.ema;
      emaCursor += 1;
    }
    while (weightCursor < ema.length && ema[weightCursor]!.measuredOn <= date) {
      latestWeight = ema[weightCursor]!.bodyweight;
      weightCursor += 1;
    }
    const priorDate = addDays(date, -CORRELATION_VOLUME_DAYS);
    while (priorCursor < ema.length && ema[priorCursor]!.measuredOn <= priorDate) {
      priorWeight = ema[priorCursor]!.bodyweight;
      priorCursor += 1;
    }

    let volumeKg = 0;
    for (let offset = 0; offset < CORRELATION_VOLUME_DAYS; offset += 1) {
      volumeKg += tonnage.get(addDays(date, -offset)) ?? 0;
    }

    return {
      date,
      calories: calories.get(date) ?? 0,
      volumeKg,
      weightKg: measured.get(date) ?? null,
      carriedWeightKg: latestWeight,
      emaKg: latestEma,
      delta7Kg: latestWeight != null && priorWeight != null ? latestWeight - priorWeight : null,
    };
  });

  return points;
}

function positiveDayCount(days: number): number {
  if (!Number.isInteger(days) || days < 1) {
    throw new RangeError("Correlation window must be a positive whole number of days.");
  }
  return days;
}

function finite(value: number | null | undefined): number {
  return value != null && Number.isFinite(value) ? value : 0;
}

function eachDate(start: string, end: string): string[] {
  const dates: string[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) dates.push(date);
  return dates;
}

function addDays(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}
