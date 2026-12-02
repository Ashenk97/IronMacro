"use client";

import { DrawEllipse, DrawLine, DrawPath } from "@/components/empty-state/draw-path";

const JARS = [
  { cx: 72, delay: 0 },
  { cx: 96, delay: 0.06 },
  { cx: 120, delay: 0.12 },
  { cx: 144, delay: 0.18 },
  { cx: 168, delay: 0.24 },
] as const;

/** Five overlapping cylindrical glass jar outlines with volume tick-marks. */
export function EmptyPrepScene() {
  return (
    <g>
      {JARS.map((jar) => (
        <Jar key={jar.cx} cx={jar.cx} delay={jar.delay} />
      ))}
    </g>
  );
}

function Jar({ cx, delay }: { cx: number; delay: number }) {
  const top = 44;
  const bottom = 148;
  const rx = 22;
  const ry = 8;
  return (
    <g>
      {/* Lid */}
      <DrawEllipse cx={cx} cy={top - 6} rx={rx - 4} ry={5} delay={delay} />
      <DrawLine x1={cx - (rx - 4)} y1={top - 6} x2={cx - (rx - 4)} y2={top} delay={delay + 0.02} />
      <DrawLine x1={cx + (rx - 4)} y1={top - 6} x2={cx + (rx - 4)} y2={top} delay={delay + 0.02} />
      {/* Mouth */}
      <DrawEllipse cx={cx} cy={top} rx={rx} ry={ry} delay={delay + 0.04} />
      {/* Body sides */}
      <DrawPath
        d={`M${cx - rx} ${top} V${bottom} M${cx + rx} ${top} V${bottom}`}
        delay={delay + 0.08}
      />
      {/* Base */}
      <DrawEllipse cx={cx} cy={bottom} rx={rx} ry={ry} delay={delay + 0.12} />
      {/* Volume tick-marks */}
      <DrawLine x1={cx + rx - 2} y1={72} x2={cx + rx + 6} y2={72} delay={delay + 0.18} />
      <DrawLine x1={cx + rx - 2} y1={96} x2={cx + rx + 6} y2={96} delay={delay + 0.22} />
      <DrawLine x1={cx + rx - 2} y1={120} x2={cx + rx + 6} y2={120} delay={delay + 0.26} />
    </g>
  );
}
