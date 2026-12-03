import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_DASHBOARD_LAYOUT,
  nextDashboardSpan,
  parseDashboardLayout,
  reorderDashboardWidgets,
  setDashboardWidgetSpan,
} from "../src/dashboard-layout.ts";

test("defaults include every dashboard module", () => {
  assert.equal(DEFAULT_DASHBOARD_LAYOUT.widgets.length, 11);
  assert.equal(DEFAULT_DASHBOARD_LAYOUT.widgets[2]?.id, "correlation-canvas");
  assert.equal(DEFAULT_DASHBOARD_LAYOUT.widgets[2]?.span, "2x1");
  assert.equal(DEFAULT_DASHBOARD_LAYOUT.widgets[1]?.id, "consistency-matrix");
  assert.equal(DEFAULT_DASHBOARD_LAYOUT.widgets[1]?.span, "2x1");
  assert.equal(DEFAULT_DASHBOARD_LAYOUT.widgets[0]?.id, "macro-rings");
  assert.equal(DEFAULT_DASHBOARD_LAYOUT.widgets[0]?.span, "2x1");
});

test("parseDashboardLayout fills missing widgets and drops unknowns", () => {
  const layout = parseDashboardLayout({
    version: 1,
    widgets: [
      { id: "recent-prs", span: "1x1" },
      { id: "not-a-widget", span: "2x2" },
      { id: "macro-rings", span: "2x1" },
    ],
  });
  assert.equal(layout.widgets[0]?.id, "recent-prs");
  assert.equal(layout.widgets[1]?.id, "macro-rings");
  assert.equal(layout.widgets[1]?.span, "2x1");
  assert.ok(layout.widgets.some((widget) => widget.id === "muscle-heatmap"));
  assert.ok(layout.widgets.some((widget) => widget.id === "volume-trend"));
  assert.equal(layout.widgets.length, 11);
  assert.ok(layout.widgets.some((widget) => widget.id === "correlation-canvas"));
  assert.ok(layout.widgets.some((widget) => widget.id === "consistency-matrix"));
});

test("reorder and span helpers are deterministic", () => {
  const moved = reorderDashboardWidgets(DEFAULT_DASHBOARD_LAYOUT, "recent-prs", "macro-rings");
  assert.equal(moved.widgets[0]?.id, "recent-prs");
  const sized = setDashboardWidgetSpan(moved, "recent-prs", "2x2");
  assert.equal(sized.widgets[0]?.span, "2x2");
  assert.equal(nextDashboardSpan("1x1"), "2x1");
  assert.equal(nextDashboardSpan("2x1"), "2x2");
  assert.equal(nextDashboardSpan("2x2"), "1x1");
});
