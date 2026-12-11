/** Standard kilogram plates, heaviest first. Colors follow common competition plates. */
export const PLATES = [
  { kg: 25, grams: 25_000, color: "#dc2626", ink: "#ffffff", diameter: 100, thickness: 7 },
  { kg: 20, grams: 20_000, color: "#1d4ed8", ink: "#ffffff", diameter: 100, thickness: 6 },
  { kg: 15, grams: 15_000, color: "#eab308", ink: "#1c1917", diameter: 88, thickness: 5 },
  { kg: 10, grams: 10_000, color: "#15803d", ink: "#ffffff", diameter: 74, thickness: 4 },
  { kg: 5, grams: 5_000, color: "#f8fafc", ink: "#1c1917", diameter: 58, thickness: 3 },
  { kg: 2.5, grams: 2_500, color: "#9f1239", ink: "#ffffff", diameter: 48, thickness: 2 },
  { kg: 1.25, grams: 1_250, color: "#cbd5e1", ink: "#1c1917", diameter: 40, thickness: 1 },
] as const;

export const BAR_OPTIONS = [
  { kg: 20, name: "Men's bar" },
  { kg: 15, name: "Women's bar" },
  { kg: 10, name: "Training bar" },
] as const;

const PAIR_STEP_GRAMS = 2_500;

/** Plates that fit on one Olympic sleeve before the stack is called an overflow. */
export const SLEEVE_PLATE_CAPACITY = 12;

export interface SleevePlate {
  kg: number;
  color: string;
  ink: string;
  diameter: number;
  thickness: number;
  /** 1 is the first plate to slide on, and it sits against the collar. */
  order: number;
}

export interface BarbellLoad {
  targetKg: number | null;
  barKg: number | null;
  exact: boolean;
  perSide: readonly SleevePlate[];
  loadedKg: number;
  remainderKg: number;
  message: string;
}

export function formatKg(kg: number): string {
  const rounded = Math.round(kg * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function loadBarbell(targetKg: number, barKg: number): BarbellLoad {
  if (!Number.isFinite(targetKg) || !Number.isFinite(barKg) || targetKg < 0 || barKg < 0) {
    return {
      targetKg: Number.isFinite(targetKg) ? targetKg : null,
      barKg: Number.isFinite(barKg) ? barKg : null,
      exact: false,
      perSide: [],
      loadedKg: 0,
      remainderKg: 0,
      message: "Enter a target weight and a bar weight of zero or more.",
    };
  }

  const targetGrams = Math.round(targetKg * 1000);
  const barGrams = Math.round(barKg * 1000);
  const targetLabel = formatKg(targetGrams / 1000);
  const barLabel = formatKg(barGrams / 1000);

  if (targetGrams < barGrams) {
    return {
      targetKg,
      barKg,
      exact: false,
      perSide: [],
      loadedKg: barGrams / 1000,
      remainderKg: 0,
      message: `The ${barLabel} kg bar is heavier than the ${targetLabel} kg target.`,
    };
  }

  const loadGrams = targetGrams - barGrams;
  const remainderGrams = loadGrams % PAIR_STEP_GRAMS;
  const loadedPlates = loadGrams - remainderGrams;
  const perSide = platesForSide(loadedPlates / 2);
  const loadedKg = (barGrams + loadedPlates) / 1000;
  const remainderKg = remainderGrams / 1000;
  const exact = remainderGrams === 0;

  return {
    targetKg,
    barKg,
    exact,
    perSide,
    loadedKg,
    remainderKg,
    message: `${describeLoad(barLabel, perSide, loadedKg, remainderKg)}${sleeveOverflow(perSide)}`,
  };
}

function platesForSide(perSideGrams: number): SleevePlate[] {
  let remaining = perSideGrams;
  const plates: SleevePlate[] = [];
  for (const plate of PLATES) {
    const count = Math.floor(remaining / plate.grams);
    for (let copy = 0; copy < count; copy += 1) {
      plates.push({
        kg: plate.kg,
        color: plate.color,
        ink: plate.ink,
        diameter: plate.diameter,
        thickness: plate.thickness,
        order: plates.length + 1,
      });
    }
    remaining -= count * plate.grams;
  }
  return plates;
}

function describeLoad(
  barLabel: string,
  perSide: readonly SleevePlate[],
  loadedKg: number,
  remainderKg: number,
): string {
  const loadedLabel = formatKg(loadedKg);
  if (perSide.length === 0 && remainderKg === 0) {
    return `No plates. The ${barLabel} kg bar is already the target.`;
  }
  const sequence = perSide.map((plate) => `${formatKg(plate.kg)} kg`).join(", then ");
  const first = perSide[0];
  const slide = first
    ? ` Each side is ${sequence}. Slide the ${formatKg(first.kg)} kg plate on first, against the collar.`
    : "";
  if (remainderKg === 0) return slide.trim();
  const remainderLabel = formatKg(remainderKg);
  return `These plates reach ${loadedLabel} kg. ${remainderLabel} kg is left over, because plates go on both sides in 2.5 kg steps.${slide}`;
}

function sleeveOverflow(perSide: readonly SleevePlate[]): string {
  const extra = perSide.length - SLEEVE_PLATE_CAPACITY;
  if (extra <= 0) return "";
  const noun = extra === 1 ? "plate overflows" : "plates overflow";
  return ` The sleeve holds ${SLEEVE_PLATE_CAPACITY} plates. ${extra} ${noun} the sleeve.`;
}
