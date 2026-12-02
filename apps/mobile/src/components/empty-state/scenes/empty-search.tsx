import { G } from "react-native-svg";

import { DrawCircle, DrawLine, StatusDot } from "@/components/empty-state/draw-stroke";

/** Concentric radar circles with a hairline crosshair. */
export function EmptySearchScene() {
  return (
    <G>
      <DrawCircle cx={120} cy={100} r={18} delay={0} />
      <DrawCircle cx={120} cy={100} r={36} delay={0.08} />
      <DrawCircle cx={120} cy={100} r={54} delay={0.16} />
      <DrawCircle cx={120} cy={100} r={72} delay={0.24} />
      <DrawCircle cx={120} cy={100} r={86} delay={0.32} pattern="2 5" />
      <DrawLine x1={120} y1={22} x2={120} y2={178} delay={0.4} />
      <DrawLine x1={34} y1={100} x2={206} y2={100} delay={0.44} />
      <DrawLine x1={112} y1={100} x2={128} y2={100} delay={0.5} />
      <DrawLine x1={120} y1={92} x2={120} y2={108} delay={0.52} />
      <DrawLine x1={120} y1={100} x2={186} y2={52} delay={0.56} />
      <StatusDot cx={120} cy={100} />
    </G>
  );
}
