import { isMicroTourId, MICRO_TOURS, type MicroTourId } from "@ironmacro/db";
import type { Tour } from "nextstepjs";

const CARD = { pointerPadding: 12, pointerRadius: 24, scrollOffset: 64, selectorRetryAttempts: 12 };
const FIELD = { pointerPadding: 8, pointerRadius: 16, scrollOffset: 64, selectorRetryAttempts: 12 };

/** Page that owns the spotlight targets for a guide. */
export const WEB_MICRO_TOUR_PATH: Record<MicroTourId, string> = {
  tour_batch_prep_reverse: "/dashboard",
  tour_superset_grouping: "/workout",
  tour_1rm_matrix: "/",
  tour_barbell_loader: "/loader",
};

const TARGETS: Record<MicroTourId, Record<string, { selector: string; side: "top" | "bottom"; field?: boolean }>> = {
  tour_batch_prep_reverse: {
    jars: { selector: "#batch-prep-jars", side: "bottom", field: true },
    total: { selector: "#batch-prep-reverse", side: "top" },
    "per-jar": { selector: "#batch-prep-per-jar", side: "top", field: true },
  },
  tour_superset_grouping: {
    exercises: { selector: "#superset-exercises", side: "bottom", field: true },
    blocks: { selector: "#superset-blocks", side: "top" },
    group: { selector: "#superset-group", side: "bottom" },
  },
  tour_1rm_matrix: {
    estimate: { selector: "#one-rm-estimate", side: "bottom" },
    source: { selector: "#one-rm-source", side: "top", field: true },
    formula: { selector: "#one-rm-formula", side: "top", field: true },
  },
  tour_barbell_loader: {
    target: { selector: "#barbell-target", side: "bottom", field: true },
    bar: { selector: "#barbell-bar", side: "bottom" },
    sleeve: { selector: "#barbell-sleeve", side: "top" },
  },
};

export const webMicroTours: Tour[] = MICRO_TOURS.map((tour) => ({
  tour: tour.id,
  steps: tour.steps.map((step) => {
    const target = TARGETS[tour.id][step.key];
    if (!target) throw new Error(`Missing web target for ${tour.id}:${step.key}`);
    return {
      title: step.title,
      content: step.body,
      selector: target.selector,
      side: target.side,
      disableInteraction: true,
      ...(target.field ? FIELD : CARD),
    };
  }),
}));

export function selectorsForMicroTour(id: MicroTourId): string[] {
  const tour = MICRO_TOURS.find((item) => item.id === id);
  if (!tour) return [];
  return tour.steps.flatMap((step) => {
    const selector = TARGETS[id][step.key]?.selector;
    return selector ? [selector] : [];
  });
}

export function readGuideParam(value: string | null): MicroTourId | null {
  return isMicroTourId(value) ? value : null;
}
