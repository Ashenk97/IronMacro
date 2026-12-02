/**
 * Pure body-composition analytics for `body_measurements` rows.
 * Units match the schema: bodyweight kg, girths cm, body_fat_pct 0–100.
 */

/** Span for the standard EMA formula α = 2 / (span + 1). */
export const BODYWEIGHT_EMA_SPAN_DAYS = 7;

/** Relative left/right gap that triggers an asymmetry alert (3%). */
export const LIMB_ASYMMETRY_THRESHOLD = 0.03;

export interface BodyMeasurementSample {
  measuredOn: string;
  bodyweight: number | null;
  bodyFatPct?: number | null;
  neck?: number | null;
  shoulders?: number | null;
  chest?: number | null;
  waist?: number | null;
  leftArm?: number | null;
  rightArm?: number | null;
  leftThigh?: number | null;
  rightThigh?: number | null;
  leftCalf?: number | null;
  rightCalf?: number | null;
}

export interface BodyweightEmaPoint {
  measuredOn: string;
  bodyweight: number;
  /** 7-day EMA ending on this sample (inclusive). */
  ema: number;
}

export interface AestheticProportions {
  /** shoulders / waist when both are present and positive. */
  shoulderToWaist: number | null;
  /** chest / waist when both are present and positive. */
  chestToWaist: number | null;
}

export type AsymmetryLimb = "arm" | "thigh";

export interface LimbAsymmetryAlert {
  limb: AsymmetryLimb;
  left: number;
  right: number;
  /** abs(left - right) / mean(left, right). Alert when this exceeds the threshold. */
  relativeDelta: number;
}

export function emaAlpha(spanDays: number = BODYWEIGHT_EMA_SPAN_DAYS): number {
  if (!(spanDays > 0) || !Number.isFinite(spanDays)) {
    throw new RangeError("EMA span must be a positive finite number.");
  }
  return 2 / (spanDays + 1);
}

/**
 * Chronological 7-day exponential moving average of scale weight.
 * Only days with a positive bodyweight contribute; water noise is smoothed
 * without inventing values for missing days.
 */
export function bodyweightEma(
  samples: readonly BodyMeasurementSample[],
  spanDays: number = BODYWEIGHT_EMA_SPAN_DAYS,
): BodyweightEmaPoint[] {
  const alpha = emaAlpha(spanDays);
  const ordered = samples
    .map((sample) => ({
      measuredOn: sample.measuredOn,
      bodyweight: positiveNumber(sample.bodyweight),
    }))
    .filter((sample): sample is { measuredOn: string; bodyweight: number } => sample.bodyweight != null)
    .sort((left, right) => left.measuredOn.localeCompare(right.measuredOn));

  let ema: number | null = null;
  const points: BodyweightEmaPoint[] = [];
  for (const sample of ordered) {
    ema = ema == null ? sample.bodyweight : alpha * sample.bodyweight + (1 - alpha) * ema;
    points.push({
      measuredOn: sample.measuredOn,
      bodyweight: sample.bodyweight,
      ema,
    });
  }
  return points;
}

export function aestheticProportions(
  sample: Pick<BodyMeasurementSample, "shoulders" | "chest" | "waist">,
): AestheticProportions {
  const waist = positiveNumber(sample.waist);
  const shoulders = positiveNumber(sample.shoulders);
  const chest = positiveNumber(sample.chest);
  return {
    shoulderToWaist: waist != null && shoulders != null ? shoulders / waist : null,
    chestToWaist: waist != null && chest != null ? chest / waist : null,
  };
}

/**
 * Flags arms or thighs when left and right diverge by more than 3% of their mean.
 */
export function limbAsymmetryAlerts(
  sample: Pick<BodyMeasurementSample, "leftArm" | "rightArm" | "leftThigh" | "rightThigh">,
  threshold: number = LIMB_ASYMMETRY_THRESHOLD,
): LimbAsymmetryAlert[] {
  const alerts: LimbAsymmetryAlert[] = [];
  const arm = asymmetryAlert("arm", sample.leftArm, sample.rightArm, threshold);
  if (arm) alerts.push(arm);
  const thigh = asymmetryAlert("thigh", sample.leftThigh, sample.rightThigh, threshold);
  if (thigh) alerts.push(thigh);
  return alerts;
}

export function relativeLimbDelta(left: number, right: number): number | null {
  const leftValue = positiveNumber(left);
  const rightValue = positiveNumber(right);
  if (leftValue == null || rightValue == null) return null;
  const mean = (leftValue + rightValue) / 2;
  return Math.abs(leftValue - rightValue) / mean;
}

function asymmetryAlert(
  limb: AsymmetryLimb,
  left: number | null | undefined,
  right: number | null | undefined,
  threshold: number,
): LimbAsymmetryAlert | null {
  const leftValue = positiveNumber(left);
  const rightValue = positiveNumber(right);
  if (leftValue == null || rightValue == null) return null;
  const relativeDelta = Math.abs(leftValue - rightValue) / ((leftValue + rightValue) / 2);
  if (relativeDelta <= threshold) return null;
  return { limb, left: leftValue, right: rightValue, relativeDelta };
}

/** Illustrative 30-day window for empty dashboards until live rows exist. */
export const DEMO_BODY_MEASUREMENTS: readonly BodyMeasurementSample[] = [
  {
    measuredOn: "2026-10-20",
    bodyweight: 83.2,
    bodyFatPct: 14.8,
    neck: 38,
    shoulders: 121,
    chest: 106,
    waist: 82,
    leftArm: 39.5,
    rightArm: 40,
    leftThigh: 58,
    rightThigh: 58.5,
    leftCalf: 37,
    rightCalf: 37.2,
  },
  {
    measuredOn: "2026-10-27",
    bodyweight: 82.4,
    bodyFatPct: 14.4,
    neck: 37.8,
    shoulders: 121.5,
    chest: 106.5,
    waist: 81,
    leftArm: 39.8,
    rightArm: 40.2,
    leftThigh: 58.2,
    rightThigh: 58.6,
    leftCalf: 37,
    rightCalf: 37.1,
  },
  {
    measuredOn: "2026-11-03",
    bodyweight: 81.6,
    bodyFatPct: 14.1,
    neck: 37.6,
    shoulders: 122,
    chest: 107,
    waist: 80,
    leftArm: 40,
    rightArm: 40.4,
    leftThigh: 58.5,
    rightThigh: 58.8,
    leftCalf: 37.1,
    rightCalf: 37.2,
  },
  {
    measuredOn: "2026-11-10",
    bodyweight: 81.1,
    bodyFatPct: 13.9,
    neck: 37.5,
    shoulders: 122.5,
    chest: 107.5,
    waist: 79.2,
    leftArm: 40.2,
    rightArm: 40.5,
    leftThigh: 58.8,
    rightThigh: 59,
    leftCalf: 37.2,
    rightCalf: 37.3,
  },
  {
    measuredOn: "2026-11-14",
    bodyweight: 80.6,
    bodyFatPct: 13.7,
    neck: 37.4,
    shoulders: 123,
    chest: 108,
    waist: 78.5,
    leftArm: 40.4,
    rightArm: 40.6,
    leftThigh: 59,
    rightThigh: 59.2,
    leftCalf: 37.3,
    rightCalf: 37.4,
  },
];

/** Display catalog for Physique Metrics bento cells. */
export const PHYSIQUE_METRICS = [
  { key: "bodyweight", label: "Weight", unit: "kg", field: "bodyweight" },
  { key: "bodyFatPct", label: "Body fat", unit: "%", field: "bodyFatPct" },
  { key: "neck", label: "Neck", unit: "CM", field: "neck" },
  { key: "shoulders", label: "Shoulders", unit: "CM", field: "shoulders" },
  { key: "chest", label: "Chest", unit: "CM", field: "chest" },
  { key: "waist", label: "Waist", unit: "CM", field: "waist" },
  { key: "leftArm", label: "Left arm", unit: "CM", field: "leftArm" },
  { key: "rightArm", label: "Right arm", unit: "CM", field: "rightArm" },
  { key: "leftThigh", label: "Left thigh", unit: "CM", field: "leftThigh" },
  { key: "rightThigh", label: "Right thigh", unit: "CM", field: "rightThigh" },
  { key: "leftCalf", label: "Left calf", unit: "CM", field: "leftCalf" },
  { key: "rightCalf", label: "Right calf", unit: "CM", field: "rightCalf" },
] as const satisfies readonly {
  key: string;
  label: string;
  unit: string;
  field: keyof BodyMeasurementSample;
}[];

export type PhysiqueMetricKey = (typeof PHYSIQUE_METRICS)[number]["key"];

export const PHYSIQUE_TREND_DAYS = 30;

export interface MetricTrendPoint {
  measuredOn: string;
  value: number;
}

export interface PhysiqueMetricView {
  key: PhysiqueMetricKey;
  label: string;
  unit: string;
  /** Latest value in the window, or null when none. */
  value: number | null;
  /** Latest minus previous sample in the window. */
  delta: number | null;
  /** Chronological values for the sparkline (oldest → newest). */
  series: readonly number[];
}

/**
 * Build one Physique Metrics cell model per catalog metric for the last N days.
 */
export function physiqueMetricViews(
  samples: readonly BodyMeasurementSample[],
  windowDays: number = PHYSIQUE_TREND_DAYS,
  today: string = localDateISO(),
): PhysiqueMetricView[] {
  const windowed = samplesInWindow(samples, windowDays, today);
  return PHYSIQUE_METRICS.map((metric) => {
    const trend = metricTrend(windowed, metric.field);
    const latest = trend.at(-1)?.value ?? null;
    const previous = trend.length >= 2 ? trend[trend.length - 2]!.value : null;
    return {
      key: metric.key,
      label: metric.label,
      unit: metric.unit,
      value: latest,
      delta: latest != null && previous != null ? latest - previous : null,
      series: trend.map((point) => point.value),
    };
  });
}

export function metricTrend(
  samples: readonly BodyMeasurementSample[],
  field: keyof BodyMeasurementSample,
): MetricTrendPoint[] {
  return samples
    .map((sample) => {
      if (field === "measuredOn") return null;
      const value = positiveNumber(sample[field] as number | null | undefined);
      if (value == null) return null;
      return { measuredOn: sample.measuredOn, value };
    })
    .filter((point): point is MetricTrendPoint => point != null)
    .sort((left, right) => left.measuredOn.localeCompare(right.measuredOn));
}

export function samplesInWindow(
  samples: readonly BodyMeasurementSample[],
  windowDays: number = PHYSIQUE_TREND_DAYS,
  today: string = localDateISO(),
): BodyMeasurementSample[] {
  const start = shiftDateISO(today, -(windowDays - 1));
  return samples
    .filter((sample) => sample.measuredOn >= start && sample.measuredOn <= today)
    .sort((left, right) => left.measuredOn.localeCompare(right.measuredOn));
}

/** Compact signed delta for badges, e.g. "+0.5 CM" / "−1.2 CM". */
export function formatMetricDelta(delta: number | null, unit: string): string | null {
  if (delta == null || !Number.isFinite(delta) || delta === 0) return null;
  const sign = delta > 0 ? "+" : "−";
  return `${sign}${formatMetricValue(Math.abs(delta))} ${unit}`;
}

export function formatMetricValue(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * Ultra-thin polyline path for an SVG sparkline. No axes or grid — just the trend.
 * Returns an empty string when there are fewer than 2 points.
 */
export function sparklinePath(
  values: readonly number[],
  width = 72,
  height = 24,
  padding = 1.5,
): string {
  const finite = values.filter((value) => Number.isFinite(value));
  if (finite.length < 2) return "";

  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const range = max - min || 1;
  const innerWidth = Math.max(width - padding * 2, 1);
  const innerHeight = Math.max(height - padding * 2, 1);
  const step = finite.length === 1 ? 0 : innerWidth / (finite.length - 1);

  return finite
    .map((value, index) => {
      const x = padding + index * step;
      const y = padding + innerHeight - ((value - min) / range) * innerHeight;
      return `${index === 0 ? "M" : "L"}${roundCoord(x)} ${roundCoord(y)}`;
    })
    .join(" ");
}

export function localDateISO(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDateISO(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(year!, month! - 1, day!);
  date.setDate(date.getDate() + deltaDays);
  return localDateISO(date);
}

function roundCoord(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}

function positiveNumber(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  return value;
}
