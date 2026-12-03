import type { Tour } from "nextstepjs";

/** nextstepjs tour name. Persistence uses profiles.completed_tours, not this string. */
export const CORE_DASHBOARD_TOUR = "core-dashboard-tour";

const CARD = { pointerPadding: 12, pointerRadius: 24, scrollOffset: 64, selectorRetryAttempts: 12 };
const PILL = { pointerPadding: 8, pointerRadius: 999, scrollOffset: 12, selectorRetryAttempts: 12 };

export const coreDashboardTour: Tour = {
  tour: CORE_DASHBOARD_TOUR,
  steps: [
    {
      title: "Quick log",
      content: "Log a set, check off a prepped jar, or toggle today’s supplements over the dashboard.",
      selector: "#telemetry-quick-log",
      side: "bottom",
      disableInteraction: true,
      ...PILL,
    },
    {
      title: "Macro rings",
      content: "Protein, carbs, fat, and calories, averaged across the horizon you have selected.",
      selector: "#macro-rings-card",
      side: "bottom",
      disableInteraction: true,
      ...CARD,
    },
    {
      title: "Batch prep",
      content: "Scale pantry staples into jar totals before the week starts.",
      selector: "#batch-prep-grid",
      side: "top",
      disableInteraction: true,
      ...CARD,
    },
    {
      title: "Muscle heatmap",
      content: "See where the week’s tonnage landed. Click a muscle to filter the grid.",
      selector: "#muscle-heatmap",
      side: "left",
      disableInteraction: true,
      ...CARD,
    },
    {
      title: "Command",
      content: "Jump to any tool. ⌘K opens the palette from anywhere.",
      selector: "#cmd-k-trigger",
      side: "bottom",
      disableInteraction: true,
      ...PILL,
    },
  ],
};
