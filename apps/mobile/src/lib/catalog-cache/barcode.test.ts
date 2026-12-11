import assert from "node:assert/strict";
import test from "node:test";

import { barcodeKeys, barcodeNotice, normalizeBarcode, resolveBarcode, scaleFoodGrams } from "./barcode.ts";
import type { BarcodedFood } from "./types.ts";

const yogurt: BarcodedFood = {
  id: 4,
  barcode: "012345678905",
  name: "Greek yogurt",
  brand: "Olympia",
  servingSize: 150,
  servingUnit: "g",
  calories: 130,
  protein: 15,
  carbs: 6,
  fat: 4,
};

test("barcode normalization keeps UPC and EAN lengths and drops everything else", () => {
  assert.equal(normalizeBarcode(" 012345678905 "), "012345678905");
  assert.equal(normalizeBarcode("01234565"), "01234565");
  assert.equal(normalizeBarcode("1234567890128"), "1234567890128");
  assert.equal(normalizeBarcode("12345"), null);
  assert.equal(normalizeBarcode("not-a-code"), null);
  assert.deepEqual(barcodeKeys("012345678905"), ["012345678905", "0012345678905"]);
  assert.deepEqual(barcodeKeys("0012345678905"), ["0012345678905", "012345678905"]);
  assert.deepEqual(barcodeKeys("1234567890128"), ["1234567890128"]);
});

test("gram weight scales the serving macros", () => {
  assert.deepEqual(scaleFoodGrams(yogurt, 75), {
    servings: 0.5,
    calories: 65,
    protein: 7.5,
    carbs: 3,
    fat: 2,
  });
  assert.equal(scaleFoodGrams(yogurt, 0), null);
  assert.equal(scaleFoodGrams(yogurt, Number.NaN), null);
});

test("a local barcode hit does not call the remote catalog", async () => {
  let remoteCalls = 0;
  const result = await resolveBarcode("012345678905", {
    local: async () => yogurt,
    remote: async () => {
      remoteCalls += 1;
      return null;
    },
    online: true,
  });
  assert.equal(remoteCalls, 0);
  assert.deepEqual(result, { status: "found", food: yogurt, origin: "local" });
});

test("a local miss falls through to the remote catalog", async () => {
  const remote = { ...yogurt, barcode: "0012345678905" };
  const result = await resolveBarcode("0012345678905", {
    local: async () => null,
    remote: async (code) => {
      assert.equal(code, "0012345678905");
      return remote;
    },
    online: true,
  });
  assert.deepEqual(result, { status: "found", food: remote, origin: "remote" });
});

test("offline and signed-out misses stay on the device", async () => {
  const offline = await resolveBarcode("012345678905", {
    local: async () => null,
    remote: async () => yogurt,
    online: false,
  });
  const signedOut = await resolveBarcode("012345678905", {
    local: async () => null,
    remote: null,
    online: true,
  });
  const unreachable = await resolveBarcode("012345678905", {
    local: async () => null,
    remote: async () => {
      throw new Error("network down");
    },
    online: true,
  });
  assert.equal(offline.status, "offline");
  assert.equal(signedOut.status, "signed-out");
  assert.equal(unreachable.status, "offline");
  assert.equal(barcodeNotice("missing"), "No food for this barcode.");
  assert.equal((await resolveBarcode("nope", { local: async () => yogurt, remote: null, online: true })).status, "invalid");
});
