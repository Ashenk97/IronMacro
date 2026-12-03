import assert from "node:assert/strict";
import test from "node:test";

import {
  hasCompletedTour,
  isMicroTourId,
  MICRO_TOURS,
  MOBILE_CORE_TOUR,
  readCompletedTours,
  WEB_CORE_TOUR,
  withCompletedTour,
  withoutMicroTours,
} from "../src/tours.ts";

test("a profile without web_core_v1 still needs the core tour", () => {
  assert.equal(hasCompletedTour(readCompletedTours(null), WEB_CORE_TOUR), false);
  assert.equal(hasCompletedTour(readCompletedTours([]), WEB_CORE_TOUR), false);
  assert.equal(hasCompletedTour(readCompletedTours(["other"]), WEB_CORE_TOUR), false);
  assert.deepEqual(readCompletedTours(["web_core_v1", 2, ""]), ["web_core_v1"]);
});

test("completing the core tour records web_core_v1 once", () => {
  const first = withCompletedTour([], WEB_CORE_TOUR);
  assert.deepEqual(first, ["web_core_v1"]);
  assert.equal(hasCompletedTour(first, WEB_CORE_TOUR), true);
  assert.deepEqual(withCompletedTour(first, WEB_CORE_TOUR), ["web_core_v1"]);
  assert.deepEqual(withCompletedTour(["alpha"], WEB_CORE_TOUR), ["alpha", "web_core_v1"]);
});

test("the mobile tour is recorded separately from the web tour", () => {
  assert.notEqual(MOBILE_CORE_TOUR, WEB_CORE_TOUR);
  const completed = withCompletedTour([WEB_CORE_TOUR], MOBILE_CORE_TOUR);
  assert.deepEqual(completed, ["web_core_v1", "mobile_core_v1"]);
  assert.equal(hasCompletedTour(completed, MOBILE_CORE_TOUR), true);
  assert.deepEqual(withCompletedTour(completed, MOBILE_CORE_TOUR), completed);
});

test("each micro-tour is an isolated 2-to-3 step guide", () => {
  const ids = MICRO_TOURS.map((tour) => tour.id);
  assert.deepEqual(ids, [
    "tour_batch_prep_reverse",
    "tour_superset_grouping",
    "tour_1rm_matrix",
    "tour_barbell_loader",
  ]);
  assert.equal(new Set(ids).size, ids.length);
  for (const tour of MICRO_TOURS) {
    assert.ok(tour.steps.length >= 2 && tour.steps.length <= 3);
    assert.equal(isMicroTourId(tour.id), true);
    const keys = tour.steps.map((step) => step.key);
    assert.equal(new Set(keys).size, keys.length);
  }
  assert.equal(isMicroTourId("web_core_v1"), false);
});

test("resetting tutorials drops module guides and keeps the core tours", () => {
  const cleared = withoutMicroTours([
    WEB_CORE_TOUR,
    "tour_1rm_matrix",
    MOBILE_CORE_TOUR,
    "tour_barbell_loader",
    "tour_batch_prep_reverse",
  ]);
  assert.deepEqual(cleared, [WEB_CORE_TOUR, MOBILE_CORE_TOUR]);
  assert.equal(hasCompletedTour(cleared, "tour_superset_grouping"), false);
});
