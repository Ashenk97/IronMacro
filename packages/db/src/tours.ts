/** First-run web dashboard tour stored on profiles.completed_tours. */
export const WEB_CORE_TOUR = "web_core_v1";

/** First-run Expo walkthrough stored on profiles.completed_tours. */
export const MOBILE_CORE_TOUR = "mobile_core_v1";

export interface MicroTourStep {
  key: string;
  title: string;
  body: string;
}

/**
 * Isolated module guides. These ids are what profiles.completed_tours stores.
 * Each guide is two or three steps and is replayed on its own.
 */
export const MICRO_TOURS = [
  {
    id: "tour_batch_prep_reverse",
    title: "Reverse batch prep",
    summary: "Change a batch total and rebuild each jar from that amount.",
    steps: [
      {
        key: "jars",
        title: "Jar count",
        body: "The multiplier turns one jar into the full batch.",
      },
      {
        key: "total",
        title: "Batch total",
        body: "Edit the total when the pantry is short. One serving is rebuilt from that amount.",
      },
      {
        key: "per-jar",
        title: "Per jar",
        body: "Each jar’s amount and macros follow the reversed total.",
      },
    ],
  },
  {
    id: "tour_superset_grouping",
    title: "Superset grouping",
    summary: "Bracket two exercises into one block, then log them as a round.",
    steps: [
      {
        key: "exercises",
        title: "Exercises",
        body: "Add two exercises. Each one starts as its own set block.",
      },
      {
        key: "blocks",
        title: "Set blocks",
        body: "Drag an exercise onto another block when they should stay together.",
      },
      {
        key: "group",
        title: "Group with next",
        body: "Group with next turns two blocks into one superset. Ungroup splits them again.",
      },
    ],
  },
  {
    id: "tour_1rm_matrix",
    title: "1RM matrix",
    summary: "Read the Epley estimate and the set it came from.",
    steps: [
      {
        key: "estimate",
        title: "Estimate",
        body: "The number is the best Epley 1RM in view.",
      },
      {
        key: "source",
        title: "Source set",
        body: "It names the exercise, weight, and reps behind that estimate.",
      },
      {
        key: "formula",
        title: "Formula",
        body: "Epley is weight × (1 + reps / 30). A single is the weight itself.",
      },
    ],
  },
  {
    id: "tour_barbell_loader",
    title: "Barbell loader",
    summary: "Turn a target weight into the plates on each sleeve.",
    steps: [
      {
        key: "target",
        title: "Target",
        body: "Enter the weight you want on the bar.",
      },
      {
        key: "bar",
        title: "Bar",
        body: "Pick the bar. Its weight is subtracted before plates are chosen.",
      },
      {
        key: "sleeve",
        title: "Sleeve",
        body: "The largest plate that fits goes on first, against the collar, on both sides.",
      },
    ],
  },
] as const;

export type MicroTourId = (typeof MICRO_TOURS)[number]["id"];

const MICRO_TOUR_IDS = new Set<string>(MICRO_TOURS.map((tour) => tour.id));

export function isMicroTourId(value: string | null | undefined): value is MicroTourId {
  return typeof value === "string" && MICRO_TOUR_IDS.has(value);
}

export function microTourById(id: MicroTourId): (typeof MICRO_TOURS)[number] {
  const tour = MICRO_TOURS.find((item) => item.id === id);
  if (!tour) throw new Error(`Unknown micro-tour ${id}`);
  return tour;
}

export function readCompletedTours(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

export function hasCompletedTour(
  completed: readonly string[] | null | undefined,
  tourId: string,
): boolean {
  return (completed ?? []).includes(tourId);
}

/** Append a tour id once. The input order is preserved. */
export function withCompletedTour(
  completed: readonly string[] | null | undefined,
  tourId: string,
): string[] {
  const next = (completed ?? []).filter((id) => id.length > 0);
  if (next.includes(tourId)) return [...next];
  return [...next, tourId];
}

/** Drop module guides. Core walkthrough ids stay so a reset does not relaunch them. */
export function withoutMicroTours(completed: readonly string[] | null | undefined): string[] {
  return readCompletedTours(completed).filter((id) => !MICRO_TOUR_IDS.has(id));
}
