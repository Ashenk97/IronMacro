import { G } from "react-native-svg";

import { DrawCircle, DrawEllipse, DrawLine, DrawPath, StatusDot } from "@/components/empty-state/draw-stroke";

/** Geometric grid of capsule and tablet outlines with a faint pulse ring. */
export function EmptySupplementsScene() {
  return (
    <G>
      <DrawCircle cx={120} cy={96} r={78} delay={0} />
      <DrawCircle cx={120} cy={96} r={62} delay={0.08} pattern="2 6" />

      <Capsule cx={64} cy={56} delay={0.12} />
      <Capsule cx={120} cy={56} delay={0.18} horizontal />
      <Capsule cx={176} cy={56} delay={0.24} />

      <Tablet cx={64} cy={104} delay={0.3} />
      <Tablet cx={120} cy={104} delay={0.36} round />
      <Tablet cx={176} cy={104} delay={0.42} />

      <Capsule cx={64} cy={148} delay={0.48} horizontal />
      <Tablet cx={120} cy={148} delay={0.54} round />
      <Capsule cx={176} cy={148} delay={0.6} />

      <StatusDot cx={120} cy={96} />
    </G>
  );
}

function Capsule({
  cx,
  cy,
  delay,
  horizontal = false,
}: {
  cx: number;
  cy: number;
  delay: number;
  horizontal?: boolean;
}) {
  if (horizontal) {
    return (
      <G>
        <DrawPath
          d={`M${cx - 22} ${cy} a10 10 0 0 1 10 -10 H${cx + 12} a10 10 0 0 1 0 20 H${cx - 12} a10 10 0 0 1 -10 -10 Z`}
          delay={delay}
        />
        <DrawLine x1={cx} y1={cy - 10} x2={cx} y2={cy + 10} delay={delay + 0.06} />
      </G>
    );
  }
  return (
    <G>
      <DrawPath
        d={`M${cx} ${cy - 22} a10 10 0 0 1 10 10 V${cy + 12} a10 10 0 0 1 -20 0 V${cy - 12} a10 10 0 0 1 10 -10 Z`}
        delay={delay}
      />
      <DrawLine x1={cx - 10} y1={cy} x2={cx + 10} y2={cy} delay={delay + 0.06} />
    </G>
  );
}

function Tablet({
  cx,
  cy,
  delay,
  round = false,
}: {
  cx: number;
  cy: number;
  delay: number;
  round?: boolean;
}) {
  if (round) {
    return (
      <G>
        <DrawCircle cx={cx} cy={cy} r={14} delay={delay} />
        <DrawLine x1={cx - 14} y1={cy} x2={cx + 14} y2={cy} delay={delay + 0.05} />
      </G>
    );
  }
  return (
    <G>
      <DrawPath
        d={`M${cx - 14} ${cy - 10} h28 a4 4 0 0 1 4 4 v12 a4 4 0 0 1 -4 4 h-28 a4 4 0 0 1 -4 -4 v-12 a4 4 0 0 1 4 -4 Z`}
        delay={delay}
      />
      <DrawEllipse cx={cx} cy={cy} rx={8} ry={5} delay={delay + 0.05} />
    </G>
  );
}
