import assert from "node:assert/strict";
import test from "node:test";

import { loadBarbell, PLATES } from "../src/barbell-loader.ts";

function sideWeights(targetKg: number, barKg: number): number[] {
  return loadBarbell(targetKg, barKg).perSide.map((plate) => plate.kg);
}

function minimumPlateCount(perSideGrams: number): number {
  const step = 1_250;
  const units = perSideGrams / step;
  const denoms = PLATES.map((plate) => plate.grams / step);
  const counts = new Array<number>(units + 1).fill(Number.POSITIVE_INFINITY);
  counts[0] = 0;
  for (let amount = 1; amount <= units; amount += 1) {
    for (const denom of denoms) {
      if (amount >= denom) counts[amount] = Math.min(counts[amount], counts[amount - denom]! + 1);
    }
  }
  return counts[units] ?? Number.POSITIVE_INFINITY;
}

test("100 kg on a 20 kg bar is a 25 kg plate and a 15 kg plate on each side", () => {
  const load = loadBarbell(100, 20);
  assert.deepEqual(sideWeights(100, 20), [25, 15]);
  assert.equal(load.exact, true);
  assert.equal(load.loadedKg, 100);
  assert.equal(load.remainderKg, 0);
  assert.equal(load.perSide[0]?.order, 1);
  assert.equal(load.perSide[1]?.order, 2);
  assert.match(load.message, /25 kg, then 15 kg/);
  assert.match(load.message, /Slide the 25 kg plate on first/);
});

test("a 60 kg target on a 20 kg bar uses one 20 kg plate per side", () => {
  assert.deepEqual(sideWeights(60, 20), [20]);
});

test("the bar alone needs an empty sleeve", () => {
  const load = loadBarbell(20, 20);
  assert.deepEqual(load.perSide, []);
  assert.equal(load.exact, true);
  assert.match(load.message, /No plates/);
});

test("102.5 kg adds the 1.25 kg plate after the larger plates", () => {
  assert.deepEqual(sideWeights(102.5, 20), [25, 15, 1.25]);
});

test("a target that is not a pair of plates reports the leftover", () => {
  const load = loadBarbell(101, 20);
  assert.deepEqual(sideWeights(101, 20), [25, 15]);
  assert.equal(load.exact, false);
  assert.equal(load.loadedKg, 100);
  assert.equal(load.remainderKg, 1);
  assert.match(load.message, /1 kg is left over/);
});

test("a target below the bar does not invent plates", () => {
  const load = loadBarbell(10, 20);
  assert.deepEqual(load.perSide, []);
  assert.match(load.message, /heavier than the 10 kg target/);
});

test("the largest-first combination uses the fewest plates", () => {
  for (let grams = 0; grams <= 150_000; grams += 1_250) {
    const targetKg = (20_000 + grams * 2) / 1000;
    const load = loadBarbell(targetKg, 20);
    const loaded = load.perSide.reduce((sum, plate) => sum + plate.kg, 0) * 1000;
    assert.equal(loaded, grams);
    assert.equal(load.perSide.length, minimumPlateCount(grams));
    const weights = load.perSide.map((plate) => plate.kg);
    assert.deepEqual(weights, [...weights].sort((left, right) => right - left));
  }
});

test("a negative weight is rejected", () => {
  const load = loadBarbell(-5, 20);
  assert.equal(load.targetKg, -5);
  assert.deepEqual(load.perSide, []);
  assert.match(load.message, /zero or more/);
});
