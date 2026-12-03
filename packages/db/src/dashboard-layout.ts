/**
 * Serializable bento dashboard layout stored on profiles.dashboard_layout.
 */

export const DASHBOARD_WIDGET_IDS = [
  "macro-rings",
  "consistency-matrix",
  "correlation-canvas",
  "muscle-heatmap",
  "volume-landmarks",
  "volume-trend",
  "recent-sets",
  "estimated-1rm",
  "supplement-checklist",
  "batch-prep-summary",
  "recent-prs",
] as const;

export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

export const DASHBOARD_SPANS = ["1x1", "2x1", "2x2"] as const;

export type DashboardSpan = (typeof DASHBOARD_SPANS)[number];

export interface DashboardWidgetLayout {
  id: DashboardWidgetId;
  span: DashboardSpan;
}

export interface DashboardLayout {
  version: 1;
  widgets: DashboardWidgetLayout[];
}

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayout = {
  version: 1,
  widgets: [
    { id: "macro-rings", span: "2x1" },
    { id: "consistency-matrix", span: "2x1" },
    { id: "correlation-canvas", span: "2x1" },
    { id: "muscle-heatmap", span: "2x2" },
    { id: "volume-landmarks", span: "2x1" },
    { id: "volume-trend", span: "2x1" },
    { id: "recent-sets", span: "1x1" },
    { id: "estimated-1rm", span: "1x1" },
    { id: "supplement-checklist", span: "1x1" },
    { id: "batch-prep-summary", span: "1x1" },
    { id: "recent-prs", span: "2x1" },
  ],
};

const WIDGET_SET = new Set<string>(DASHBOARD_WIDGET_IDS);
const SPAN_SET = new Set<string>(DASHBOARD_SPANS);

export function isDashboardWidgetId(value: string): value is DashboardWidgetId {
  return WIDGET_SET.has(value);
}

export function isDashboardSpan(value: string): value is DashboardSpan {
  return SPAN_SET.has(value);
}

export function nextDashboardSpan(span: DashboardSpan): DashboardSpan {
  const index = DASHBOARD_SPANS.indexOf(span);
  return DASHBOARD_SPANS[(index + 1) % DASHBOARD_SPANS.length] ?? "1x1";
}

/**
 * Normalize a stored JSON value into a complete layout (missing widgets appended
 * from defaults; unknown ids dropped).
 */
export function parseDashboardLayout(value: unknown): DashboardLayout {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return cloneLayout(DEFAULT_DASHBOARD_LAYOUT);
  }

  const record = value as Record<string, unknown>;
  const rawWidgets = Array.isArray(record.widgets) ? record.widgets : [];
  const seen = new Set<DashboardWidgetId>();
  const widgets: DashboardWidgetLayout[] = [];

  for (const entry of rawWidgets) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id : "";
    const span = typeof item.span === "string" ? item.span : "";
    if (!isDashboardWidgetId(id) || seen.has(id)) continue;
    seen.add(id);
    widgets.push({
      id,
      span: isDashboardSpan(span)
        ? span
        : (DEFAULT_DASHBOARD_LAYOUT.widgets.find((widget) => widget.id === id)?.span ?? "1x1"),
    });
  }

  for (const fallback of DEFAULT_DASHBOARD_LAYOUT.widgets) {
    if (seen.has(fallback.id)) continue;
    widgets.push({ ...fallback });
  }

  return { version: 1, widgets };
}

export function reorderDashboardWidgets(
  layout: DashboardLayout,
  activeId: string,
  overId: string,
): DashboardLayout {
  if (activeId === overId) return layout;
  const from = layout.widgets.findIndex((widget) => widget.id === activeId);
  const to = layout.widgets.findIndex((widget) => widget.id === overId);
  if (from < 0 || to < 0) return layout;
  const widgets = [...layout.widgets];
  const [moved] = widgets.splice(from, 1);
  if (!moved) return layout;
  widgets.splice(to, 0, moved);
  return { version: 1, widgets };
}

export function setDashboardWidgetSpan(
  layout: DashboardLayout,
  id: DashboardWidgetId,
  span: DashboardSpan,
): DashboardLayout {
  return {
    version: 1,
    widgets: layout.widgets.map((widget) => (widget.id === id ? { ...widget, span } : widget)),
  };
}

function cloneLayout(layout: DashboardLayout): DashboardLayout {
  return {
    version: 1,
    widgets: layout.widgets.map((widget) => ({ ...widget })),
  };
}
