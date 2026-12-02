"use client";

import { formatMacro, MACRO_COLORS, type DailyMacros } from "@ironmacro/db";

import { Measure } from "@/components/measure";
import { PressScale } from "@/components/press-scale";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { useEffect, useState } from "react";

const SIZE = 280;
const CENTER = SIZE / 2;
const STROKE = 14;

const RINGS = [
  { key: "protein" as const, unit: "g protein", radius: 118, color: MACRO_COLORS.protein },
  { key: "carbs" as const, unit: "g carbs", radius: 96, color: MACRO_COLORS.carbs },
  { key: "fat" as const, unit: "g fat", radius: 74, color: MACRO_COLORS.fat },
];

export function MacroRings({ summary }: { summary: DailyMacros }) {
  const label = `Calories ${formatMacro(summary.calories.consumed)} of ${formatMacro(summary.calories.target)}. Protein ${Math.round(summary.protein.ratio * 100)} percent. Carbs ${Math.round(summary.carbs.ratio * 100)} percent. Fat ${Math.round(summary.fat.ratio * 100)} percent.`;

  return (
    <PressScale className="flex w-full flex-col items-center gap-5">
      <div className="relative size-72">
        <svg role="img" aria-label={label} viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full">
          <title>{label}</title>
          {RINGS.map((ring) => (
            <ProgressRing
              key={ring.key}
              radius={ring.radius}
              color={ring.color}
              fill={summary[ring.key].fill}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2">
          <AnimatedCalories value={summary.calories.consumed} />
          <Measure value={formatMacro(summary.calories.target)} unit="kcal target" size="sm" />
        </div>
      </div>
      <ul className="grid w-full gap-3 sm:grid-cols-3">
        {RINGS.map((ring) => {
          const item = summary[ring.key];
          return (
            <li key={ring.key}>
              <PressScale className="flex items-baseline gap-2">
                <span className="size-3 shrink-0 self-center rounded-full" style={{ backgroundColor: ring.color }} />
                <span className="inline-flex flex-wrap items-baseline gap-1.5">
                  <span className="text-figure-md">{formatMacro(item.consumed)}</span>
                  <span className="text-unit text-muted-foreground">/</span>
                  <span className="text-figure-md">{formatMacro(item.target)}</span>
                  <span className="text-unit text-muted-foreground">{ring.unit}</span>
                  <span className="text-figure-sm text-muted-foreground">{Math.round(item.ratio * 100)}</span>
                  <span className="text-unit text-muted-foreground">%</span>
                </span>
              </PressScale>
            </li>
          );
        })}
      </ul>
    </PressScale>
  );
}

function ProgressRing({ radius, color, fill }: { radius: number; color: string; fill: number }) {
  const circumference = 2 * Math.PI * radius;
  return (
    <>
      <circle
        cx={CENTER}
        cy={CENTER}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.12}
        strokeWidth={STROKE}
      />
      <motion.circle
        cx={CENTER}
        cy={CENTER}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={circumference}
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: circumference * (1 - fill) }}
        transition={{ type: "spring", stiffness: 70, damping: 16, mass: 0.7 }}
        transform={`rotate(-90 ${CENTER} ${CENTER})`}
      />
    </>
  );
}

function AnimatedCalories({ value }: { value: number }) {
  const source = useMotionValue(0);
  const spring = useSpring(source, { stiffness: 70, damping: 16, mass: 0.7 });
  const rounded = useTransform(spring, (latest) => Math.round(latest));
  const [shown, setShown] = useState(0);

  useEffect(() => {
    source.set(value);
  }, [source, value]);

  useEffect(() => {
    const unsubscribe = rounded.on("change", (latest) => setShown(latest));
    return unsubscribe;
  }, [rounded]);

  return <Measure value={shown} unit="kcal" size="lg" aria-hidden="true" />;
}
