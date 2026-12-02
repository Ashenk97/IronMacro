"use client";

import { cn } from "cn";
import type { ReactNode } from "react";

import { EmptyPrepScene } from "@/components/empty-state/scenes/empty-prep";
import { EmptySearchScene } from "@/components/empty-state/scenes/empty-search";
import { EmptySupplementsScene } from "@/components/empty-state/scenes/empty-supplements";
import { EmptyWorkoutScene } from "@/components/empty-state/scenes/empty-workout";

export type EmptyScene = "empty-workout" | "empty-prep" | "empty-supplements" | "empty-search";

const SCENES: Record<EmptyScene, () => ReactNode> = {
  "empty-workout": () => <EmptyWorkoutScene />,
  "empty-prep": () => <EmptyPrepScene />,
  "empty-supplements": () => <EmptySupplementsScene />,
  "empty-search": () => <EmptySearchScene />,
};

const LABELS: Record<EmptyScene, string> = {
  "empty-workout": "Empty workout",
  "empty-prep": "Empty meal prep",
  "empty-supplements": "Empty supplements",
  "empty-search": "Empty search",
};

/**
 * Geometric line-drawn empty-state illustration.
 * Strokes dissolve into the OLED canvas via a radial mask.
 */
export function EmptyStateIllustration({
  scene,
  className,
  label,
}: {
  scene: EmptyScene;
  className?: string;
  label?: string;
}) {
  const Scene = SCENES[scene];
  return (
    <div
      role="img"
      aria-label={label ?? LABELS[scene]}
      className={cn(
        "pointer-events-none mx-auto flex w-full max-w-[240px] select-none justify-center",
        "[mask-image:radial-gradient(circle_at_center,black_32%,transparent_72%)]",
        "[-webkit-mask-image:radial-gradient(circle_at_center,black_32%,transparent_72%)]",
        className,
      )}
    >
      <svg
        viewBox="0 0 240 200"
        width="100%"
        height="100%"
        className="aspect-[6/5] overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <Scene />
      </svg>
    </div>
  );
}

/** Illustration + short muted copy for empty list panels. */
export function EmptyState({
  scene,
  title,
  description,
  className,
}: {
  scene: EmptyScene;
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-4 py-8 text-center", className)}>
      <EmptyStateIllustration scene={scene} label={title} />
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted-foreground">{description}</p> : null}
    </div>
  );
}
