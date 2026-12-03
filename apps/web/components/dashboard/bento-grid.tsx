"use client";

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  isDashboardWidgetId,
  type MicroTourId,
  isMuscleFilterRelated,
  nextDashboardSpan,
  type DashboardLayout,
  type DashboardSpan,
  type DashboardWidgetId,
  type DashboardWidgetLayout,
} from "@ironmacro/db";
import { motion } from "framer-motion";
import { useMemo, useState, type ReactNode } from "react";

import {
  DashboardDropZonePlaceholder,
  DashboardWidget,
  dashboardSpanClass,
} from "@/components/dashboard/dashboard-widget";
import { BatchPrepSummaryWidget } from "@/components/dashboard/widgets/batch-prep-summary-widget";
import { ConsistencyMatrix } from "@/components/dashboard/widgets/consistency-matrix";
import { CorrelationCanvas } from "@/components/dashboard/widgets/correlation-canvas";
import { Estimated1rmWidget } from "@/components/dashboard/widgets/estimated-1rm-widget";
import { MacroRingsWidget } from "@/components/dashboard/widgets/macro-rings-widget";
import { MuscleHeatmapWidget } from "@/components/dashboard/widgets/muscle-heatmap-widget";
import { RecentPrsWidget } from "@/components/dashboard/widgets/recent-prs-widget";
import { RecentSetsWidget } from "@/components/dashboard/widgets/recent-sets-widget";
import { SupplementChecklistWidget } from "@/components/dashboard/widgets/supplement-checklist-widget";
import { VolumeLandmarksWidget } from "@/components/dashboard/widgets/volume-landmarks-widget";
import { VolumeTrendWidget } from "@/components/dashboard/widgets/volume-trend-widget";
import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import { cn } from "cn";

const HELP_TOUR: Partial<Record<DashboardWidgetId, MicroTourId>> = {
  "batch-prep-summary": "tour_batch_prep_reverse",
  "estimated-1rm": "tour_1rm_matrix",
};

const TOUR_ANCHOR: Partial<Record<DashboardWidgetId, string>> = {
  "macro-rings": "macro-rings-card",
  "batch-prep-summary": "batch-prep-grid",
  "muscle-heatmap": "muscle-heatmap",
};

const META: Record<
  DashboardWidgetId,
  { title: string; eyebrow: string; description: string }
> = {
  "macro-rings": {
    title: "Macro rings",
    eyebrow: "Daily macros",
    description: "Average intake against targets for the selected horizon.",
  },
  "consistency-matrix": {
    title: "Consistency",
    eyebrow: "365-day protocol",
    description: "One square per day. The accent marks a 100% protocol day.",
  },
  "correlation-canvas": {
    title: "Correlation",
    eyebrow: "Weight · intake · tonnage",
    description: "Daily calories behind the 7-day weight average and rolling weekly volume.",
  },
  "muscle-heatmap": {
    title: "Muscle heatmap",
    eyebrow: "Training volume",
    description: "Working tonnage on the figure. Click a muscle to filter.",
  },
  "volume-landmarks": {
    title: "MEV · MAV · MRV",
    eyebrow: "Weekly volume landmarks",
    description: "Rolling set counts by target muscle.",
  },
  "volume-trend": {
    title: "Volume trend",
    eyebrow: "Progressive overload",
    description: "Weekly tonnage with a rolling average.",
  },
  "recent-sets": {
    title: "Recent sets",
    eyebrow: "Training feed",
    description: "Latest working sets in the horizon.",
  },
  "estimated-1rm": {
    title: "Estimated 1RM",
    eyebrow: "Strength",
    description: "Best Epley estimate in the horizon.",
  },
  "supplement-checklist": {
    title: "Supplement stack",
    eyebrow: "Daily checklist",
    description: "Mark today’s stack as taken.",
  },
  "batch-prep-summary": {
    title: "Batch prep",
    eyebrow: "Meal prep",
    description: "Jar scaling from catalog staples.",
  },
  "recent-prs": {
    title: "Recent PRs",
    eyebrow: "Personal records",
    description: "Latest weight, rep, volume, and 1RM PRs.",
  },
};

export function BentoGrid({
  layout,
  editing,
  onChange,
}: {
  layout: DashboardLayout;
  editing: boolean;
  onChange: (layout: DashboardLayout) => void;
}) {
  const [activeId, setActiveId] = useState<DashboardWidgetId | null>(null);
  const selectedMuscle = useDashboardFilterStore((state) => state.selectedMuscle);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = useMemo(() => layout.widgets.map((widget) => widget.id), [layout.widgets]);
  const activeWidget = layout.widgets.find((widget) => widget.id === activeId) ?? null;

  function onDragStart(event: DragStartEvent) {
    if (!editing) return;
    const id = String(event.active.id);
    if (isDashboardWidgetId(id)) setActiveId(id);
  }

  function onDragEnd(event: DragEndEvent) {
    const overId = event.over?.id;
    const fromId = String(event.active.id);
    setActiveId(null);
    if (!editing || !overId || fromId === String(overId)) return;
    const oldIndex = layout.widgets.findIndex((widget) => widget.id === fromId);
    const newIndex = layout.widgets.findIndex((widget) => widget.id === String(overId));
    if (oldIndex < 0 || newIndex < 0) return;
    onChange({
      version: 1,
      widgets: arrayMove(layout.widgets, oldIndex, newIndex),
    });
  }

  function cycleSpan(id: DashboardWidgetId) {
    onChange({
      version: 1,
      widgets: layout.widgets.map((widget) =>
        widget.id === id ? { ...widget, span: nextDashboardSpan(widget.span) } : widget,
      ),
    });
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <SortableContext items={ids} strategy={rectSortingStrategy} disabled={!editing}>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:auto-rows-[minmax(14rem,auto)]">
          {layout.widgets.map((widget) => (
            <SortableDashboardTile
              key={widget.id}
              widget={widget}
              editing={editing}
              dimmed={selectedMuscle != null && !isMuscleFilterRelated(widget.id)}
              isOverlaySource={activeId === widget.id}
              onCycleSpan={() => cycleSpan(widget.id)}
            />
          ))}
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={null}>
        {activeWidget ? (
          <div className={cn("w-full max-w-xl opacity-95", dashboardSpanClass(activeWidget.span))}>
            <WidgetShell widget={activeWidget} editing dragging>
              <p className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">
                Moving · {activeWidget.span}
              </p>
            </WidgetShell>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function SortableDashboardTile({
  widget,
  editing,
  dimmed,
  isOverlaySource,
  onCycleSpan,
}: {
  widget: DashboardWidgetLayout;
  editing: boolean;
  dimmed: boolean;
  isOverlaySource: boolean;
  onCycleSpan: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } = useSortable({
    id: widget.id,
    disabled: !editing,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <motion.div
      ref={setNodeRef}
      layout
      layoutId={`dashboard-widget-${widget.id}`}
      style={style}
      className={cn(
        "min-w-0 transition-opacity duration-300",
        dashboardSpanClass(widget.span),
        dimmed && "opacity-40",
      )}
      transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.7 }}
    >
      {editing && isDragging ? (
        <DashboardDropZonePlaceholder label="Drop zone" />
      ) : (
        <WidgetShell
          widget={widget}
          editing={editing}
          dragging={isOverlaySource}
          dropTarget={editing && isOver && !isDragging}
          dragHandleProps={{ ...attributes, ...listeners }}
          onCycleSpan={onCycleSpan}
        >
          {renderWidgetBody(widget.id)}
        </WidgetShell>
      )}
    </motion.div>
  );
}

function WidgetShell({
  widget,
  editing,
  dragging,
  dropTarget,
  dragHandleProps,
  onCycleSpan,
  children,
}: {
  widget: DashboardWidgetLayout;
  editing: boolean;
  dragging?: boolean;
  dropTarget?: boolean;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
  onCycleSpan?: () => void;
  children: ReactNode;
}) {
  const meta = META[widget.id];
  return (
    <DashboardWidget
      id={TOUR_ANCHOR[widget.id]}
      title={meta.title}
      eyebrow={meta.eyebrow}
      description={meta.description}
      editing={editing}
      dragging={dragging}
      dropTarget={dropTarget}
      dragHandleProps={dragHandleProps}
          onCycleSpan={onCycleSpan}
          helpTour={HELP_TOUR[widget.id]}
          span={widget.span as DashboardSpan}
        >
      {children}
    </DashboardWidget>
  );
}

function renderWidgetBody(id: DashboardWidgetId): ReactNode {
  switch (id) {
    case "macro-rings":
      return <MacroRingsWidget />;
    case "consistency-matrix":
      return <ConsistencyMatrix />;
    case "correlation-canvas":
      return <CorrelationCanvas />;
    case "muscle-heatmap":
      return <MuscleHeatmapWidget />;
    case "volume-landmarks":
      return <VolumeLandmarksWidget />;
    case "volume-trend":
      return <VolumeTrendWidget />;
    case "recent-sets":
      return <RecentSetsWidget />;
    case "estimated-1rm":
      return <Estimated1rmWidget />;
    case "supplement-checklist":
      return <SupplementChecklistWidget />;
    case "batch-prep-summary":
      return <BatchPrepSummaryWidget />;
    case "recent-prs":
      return <RecentPrsWidget />;
  }
}
