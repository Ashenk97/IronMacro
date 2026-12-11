import type { BarcodedFood } from "./types.ts";

const FOOD_BARCODE = /^(?:\d{6}|\d{7}|\d{8}|\d{12}|\d{13})$/;

export type BarcodeLookup =
  | { status: "invalid" }
  | { status: "found"; food: BarcodedFood; origin: "local" | "remote" }
  | { status: "missing" }
  | { status: "offline" }
  | { status: "signed-out" };

export interface ScaledFood {
  servings: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Digits only, limited to UPC-E, EAN-8, UPC-A, and EAN-13 lengths. */
export function normalizeBarcode(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  return FOOD_BARCODE.test(digits) ? digits : null;
}

/**
 * Lookup keys for one scan. A 12-digit UPC-A and the same code with a leading
 * zero (EAN-13) address the same product.
 */
export function barcodeKeys(value: string): string[] {
  const code = normalizeBarcode(value);
  if (!code) return [];
  const keys = new Set<string>([code]);
  if (code.length === 12) keys.add(`0${code}`);
  if (code.length === 13 && code.startsWith("0")) keys.add(code.slice(1));
  return [...keys];
}

export function scaleFoodGrams(food: BarcodedFood, grams: number): ScaledFood | null {
  if (!Number.isFinite(grams) || grams <= 0) return null;
  if (!Number.isFinite(food.servingSize) || food.servingSize <= 0) return null;
  const servings = grams / food.servingSize;
  return {
    servings,
    calories: food.calories * servings,
    protein: food.protein * servings,
    carbs: food.carbs * servings,
    fat: food.fat * servings,
  };
}

export async function resolveBarcode(
  raw: string,
  deps: {
    local: (code: string) => Promise<BarcodedFood | null>;
    remote: ((code: string) => Promise<BarcodedFood | null>) | null;
    online: boolean;
  },
): Promise<BarcodeLookup> {
  if (barcodeKeys(raw).length === 0) return { status: "invalid" };
  const local = await deps.local(raw);
  if (local) return { status: "found", food: local, origin: "local" };
  if (!deps.online) return { status: "offline" };
  if (!deps.remote) return { status: "signed-out" };
  try {
    const food = await deps.remote(raw);
    if (!food) return { status: "missing" };
    return { status: "found", food, origin: "remote" };
  } catch {
    return { status: "offline" };
  }
}

export function barcodeNotice(status: Exclude<BarcodeLookup["status"], "found" | "invalid">): string {
  switch (status) {
    case "missing":
      return "No food for this barcode.";
    case "offline":
      return "Offline. This barcode isn't saved on the device.";
    case "signed-out":
      return "Sign in to look up barcodes that aren't on this device.";
  }
}
