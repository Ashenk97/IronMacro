"use client";

import { cn } from "cn";
import { motion, type SVGMotionProps } from "framer-motion";

const DRAW = {
  initial: { pathLength: 0, opacity: 0 },
  animate: { pathLength: 1, opacity: 1 },
  transition: { duration: 0.8, ease: "easeOut" as const },
};

/** Shared line-draw motion.path — 1.25px round stroke, no fill. */
export function DrawPath({
  className,
  delay = 0,
  ...props
}: SVGMotionProps<SVGPathElement> & { delay?: number }) {
  return (
    <motion.path
      fill="none"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
      className={cn("stroke-zinc-300 dark:stroke-zinc-800", className)}
      initial={{ pathLength: 0, opacity: 0 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 0.8, ease: "easeOut", delay }}
    />
  );
}

/** Same draw treatment for circles (pathLength is supported on SVG shapes). */
export function DrawCircle({
  className,
  delay = 0,
  ...props
}: SVGMotionProps<SVGCircleElement> & { delay?: number }) {
  return (
    <motion.circle
      fill="none"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
      className={cn("stroke-zinc-300 dark:stroke-zinc-800", className)}
      initial={DRAW.initial}
      animate={DRAW.animate}
      transition={{ ...DRAW.transition, delay }}
    />
  );
}

export function DrawEllipse({
  className,
  delay = 0,
  ...props
}: SVGMotionProps<SVGEllipseElement> & { delay?: number }) {
  return (
    <motion.ellipse
      fill="none"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
      className={cn("stroke-zinc-300 dark:stroke-zinc-800", className)}
      initial={DRAW.initial}
      animate={DRAW.animate}
      transition={{ ...DRAW.transition, delay }}
    />
  );
}

export function DrawLine({
  className,
  delay = 0,
  ...props
}: SVGMotionProps<SVGLineElement> & { delay?: number }) {
  return (
    <motion.line
      fill="none"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
      className={cn("stroke-zinc-300 dark:stroke-zinc-800", className)}
      initial={DRAW.initial}
      animate={DRAW.animate}
      transition={{ ...DRAW.transition, delay }}
    />
  );
}
