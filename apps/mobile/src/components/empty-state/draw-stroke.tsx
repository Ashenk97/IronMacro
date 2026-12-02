import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { Circle, Ellipse, Path, type CircleProps, type EllipseProps, type PathProps } from "react-native-svg";

import { useTheme } from "@/hooks/use-theme";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

const STROKE_WIDTH = 1.25;
const DRAW_MS = 800;
const EASE = Easing.out(Easing.cubic);

type Measurable = {
  getTotalLength?: () => number;
};

/** iOS often returns 0 from getTotalLength before layout settles — retry after a frame. */
function readLength(node: Measurable | null, fallback = 0): number {
  if (!node?.getTotalLength) return fallback;
  try {
    const total = node.getTotalLength();
    return Number.isFinite(total) && total > 0 ? total : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Drives strokeDasharray + strokeDashoffset via withTiming for a 60fps line-draw.
 * When `knownLength` is set (circle / line), skips measurement.
 * When measuring paths, wraps getTotalLength in a setTimeout guard (critical on iOS).
 */
function useStrokeDraw(delayMs: number, knownLength?: number, pattern?: string) {
  const progress = useSharedValue(0);
  const length = useSharedValue(knownLength && knownLength > 0 ? knownLength : 0);
  const nodeRef = useRef<Measurable | null>(null);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const start = (total: number) => {
      if (cancelled || total <= 0) return;
      length.value = total;
      progress.value = 0;
      progress.value = withDelay(delayMs, withTiming(1, { duration: DRAW_MS, easing: EASE }));
    };

    const measure = () => {
      if (cancelled) return;
      if (knownLength && knownLength > 0) {
        start(knownLength);
        return;
      }
      const total = readLength(nodeRef.current);
      if (total > 0) {
        start(total);
        return;
      }
      // Guard: iOS getTotalLength can return 0 on first paint — wait and retry.
      retryTimer = setTimeout(measure, Platform.OS === "ios" ? 32 : 16);
    };

    const boot = setTimeout(measure, Platform.OS === "ios" ? 50 : 0);
    return () => {
      cancelled = true;
      clearTimeout(boot);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [delayMs, knownLength, length, progress]);

  const animatedProps = useAnimatedProps(() => {
    const total = length.value;
    if (total <= 0) {
      return {
        strokeDasharray: pattern ?? "0 1",
        strokeDashoffset: 1,
      };
    }
    if (pattern) {
      return {
        strokeDasharray: pattern,
        strokeDashoffset: total * (1 - progress.value),
      };
    }
    return {
      strokeDasharray: `${total} ${total}`,
      strokeDashoffset: total * (1 - progress.value),
    };
  });

  return { nodeRef, animatedProps };
}

type DrawExtras = {
  delay?: number;
  /** Static dash pattern (placeholder plate / radar rings) while offset still animates. */
  pattern?: string;
};

export function DrawPath({ delay = 0, pattern, ...props }: PathProps & DrawExtras) {
  const theme = useTheme();
  const { nodeRef, animatedProps } = useStrokeDraw(delay * 1000, undefined, pattern);

  return (
    <AnimatedPath
      ref={nodeRef as never}
      fill="none"
      stroke={theme.hairline}
      strokeWidth={STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
      animatedProps={animatedProps}
    />
  );
}

export function DrawCircle({ delay = 0, r = 0, pattern, ...props }: CircleProps & DrawExtras) {
  const theme = useTheme();
  const circumference = 2 * Math.PI * Number(r);
  const { animatedProps } = useStrokeDraw(delay * 1000, circumference, pattern);

  return (
    <AnimatedCircle
      fill="none"
      stroke={theme.hairline}
      strokeWidth={STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      r={r}
      {...props}
      animatedProps={animatedProps}
    />
  );
}

export function DrawEllipse({ delay = 0, rx = 0, ry = 0, ...props }: EllipseProps & DrawExtras) {
  const theme = useTheme();
  const a = Number(rx);
  const b = Number(ry);
  const approx = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
  const { animatedProps } = useStrokeDraw(delay * 1000, approx);

  return (
    <AnimatedEllipse
      fill="none"
      stroke={theme.hairline}
      strokeWidth={STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      rx={rx}
      ry={ry}
      {...props}
      animatedProps={animatedProps}
    />
  );
}

/** Line as Path so dash-offset draw shares the Path measurement path when needed. */
export function DrawLine({
  x1,
  y1,
  x2,
  y2,
  delay = 0,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  delay?: number;
}) {
  const theme = useTheme();
  const known = Math.hypot(x2 - x1, y2 - y1);
  const { animatedProps } = useStrokeDraw(delay * 1000, known);

  return (
    <AnimatedPath
      d={`M${x1} ${y1} L${x2} ${y2}`}
      fill="none"
      stroke={theme.hairline}
      strokeWidth={STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      animatedProps={animatedProps}
    />
  );
}

/** Sole accent in the illustration — 4px diameter status dot. */
export function StatusDot({ cx, cy }: { cx: number; cy: number }) {
  const theme = useTheme();
  return <Circle cx={cx} cy={cy} r={2} fill={theme.accent} stroke="none" />;
}
