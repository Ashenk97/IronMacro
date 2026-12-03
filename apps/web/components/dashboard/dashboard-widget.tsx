"use client";

import type { DashboardSpan, MicroTourId } from "@ironmacro/db";
import { cn } from "cn";
import { GripVertical } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { TourHelpButton } from "@/components/tour/tour-help-button";
import Link from "next/link";

const SPAN_CLASS: Record<DashboardSpan, string> = {
  "1x1": "md:col-span-1 md:row-span-1",
  "2x1": "md:col-span-2 md:row-span-1",
  "2x2": "md:col-span-2 md:row-span-2",
};

export function dashboardSpanClass(span: DashboardSpan): string {
  return SPAN_CLASS[span];
}

export function DashboardWidget({
  id,
  title,
  eyebrow,
  description,
  editing,
  dragging,
  dropTarget,
  dragHandleProps,
  onCycleSpan,
  helpTour,
  span,
  style,
  className,
  children,
}: {
  id?: string;
  title: string;
  eyebrow?: string;
  description?: string;
  editing: boolean;
  dragging?: boolean;
  dropTarget?: boolean;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
  onCycleSpan?: () => void;
  helpTour?: MicroTourId;
  span: DashboardSpan;
  style?: CSSProperties;
  className?: string;
  children: ReactNode;
}) {
  return (
    <article
      id={id}
      style={style}
      className={cn(
        "relative flex h-full min-h-[14rem] flex-col gap-6 rounded-3xl bg-zinc-50 py-8 text-card-foreground shadow-md dark:border dark:border-zinc-900 dark:bg-zinc-950 dark:shadow-none",
        editing && "border border-transparent dark:border-zinc-900",
        dropTarget && "border border-dashed border-zinc-800 dark:border-zinc-800",
        dragging && "opacity-60 shadow-none",
        className,
      )}
    >
      {editing ? (
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1">
          {onCycleSpan ? (
            <button
              type="button"
              onClick={onCycleSpan}
              className="rounded border border-zinc-800 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-zinc-400 uppercase backdrop-blur-sm"
              aria-label={`Resize ${title}, currently ${span}`}
            >
              {span}
            </button>
          ) : null}
          <button
            type="button"
            aria-label={`Drag ${title}`}
            className="flex size-8 cursor-grab items-center justify-center rounded-md border border-zinc-800 bg-black/40 text-zinc-400 backdrop-blur-sm active:cursor-grabbing"
            {...dragHandleProps}
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
        </div>
      ) : (
        <div className="absolute top-8 right-8 z-20">
          {helpTour ? <TourHelpButton tourId={helpTour} /> : <TutorialsMark />}
        </div>
      )}

      <header className="flex flex-col gap-2 px-8 pr-16">
        {eyebrow ? <p className="text-meta text-muted-foreground">{eyebrow}</p> : null}
        <h2 className="text-section-title">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-8">{children}</div>
    </article>
  );
}

const helpClass =
  "inline-flex size-[18px] shrink-0 items-center justify-center rounded-full border border-zinc-800 font-mono text-[11px] leading-none text-zinc-500 hover:text-white";

function TutorialsMark() {
  return (
    <Link href="/#tutorials" aria-label="Tutorials and guides" className={helpClass}>
      ?
    </Link>
  );
}

/** 1px dashed placeholder shown under the active drag in edit mode. */
export function DashboardDropZonePlaceholder({ label }: { label: string }) {
  return (
    <div
      aria-hidden
      className="flex h-full min-h-[14rem] items-center justify-center rounded-3xl border border-dashed border-zinc-800 bg-transparent"
    >
      <span className="font-mono text-[10px] tracking-[0.16em] text-zinc-600 uppercase">{label}</span>
    </div>
  );
}
