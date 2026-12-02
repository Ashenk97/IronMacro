import { G } from "react-native-svg";

import { DrawCircle, DrawLine, DrawPath, StatusDot } from "@/components/empty-state/draw-stroke";

/** Minimalist isometric barbell rack with one dashed plate placeholder. */
export function EmptyWorkoutScene() {
  return (
    <G>
      <DrawLine x1={28} y1={148} x2={212} y2={148} delay={0} />
      <DrawPath d="M56 148 V52 M184 148 V52" delay={0.05} />
      <DrawPath d="M56 68 H184 M56 96 H184 M56 124 H184" delay={0.1} />
      <DrawPath d="M56 96 H48 V104 M184 96 H192 V104" delay={0.15} />
      <DrawLine x1={40} y1={100} x2={200} y2={100} delay={0.2} />
      <DrawCircle cx={52} cy={100} r={18} delay={0.28} />
      <DrawCircle cx={52} cy={100} r={10} delay={0.32} />
      <DrawCircle cx={188} cy={100} r={14} delay={0.36} />
      <DrawCircle cx={188} cy={100} r={22} delay={0.42} pattern="3.5 4.5" />
      <DrawLine x1={72} y1={96} x2={72} y2={104} delay={0.48} />
      <DrawLine x1={168} y1={96} x2={168} y2={104} delay={0.5} />
      <StatusDot cx={52} cy={100} />
    </G>
  );
}
