import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, G, Mask, RadialGradient, Rect, Stop } from "react-native-svg";

import { EmptyPrepScene } from "@/components/empty-state/scenes/empty-prep";
import { EmptySearchScene } from "@/components/empty-state/scenes/empty-search";
import { EmptySupplementsScene } from "@/components/empty-state/scenes/empty-supplements";
import { EmptyWorkoutScene } from "@/components/empty-state/scenes/empty-workout";
import { Typography } from "@/components/typography";
import { Spacing } from "@/constants/theme";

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
 * Geometric line-drawn empty-state illustration on the OLED canvas.
 * Hairline strokes use theme.hairline (#27272A); accent is reserved for StatusDot.
 */
export function EmptyStateIllustration({
  scene,
  style,
  label,
}: {
  scene: EmptyScene;
  style?: StyleProp<ViewStyle>;
  label?: string;
}) {
  const Scene = SCENES[scene];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ?? LABELS[scene]}
      style={[styles.frame, style]}
      pointerEvents="none"
    >
      <Svg width="100%" height="100%" viewBox="0 0 240 200" fill="none">
        <Defs>
          <RadialGradient id="emptyFade" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor="#ffffff" stopOpacity={1} />
            <Stop offset="40%" stopColor="#ffffff" stopOpacity={1} />
            <Stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
          </RadialGradient>
          <Mask id="emptyMask" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="200">
            <Rect x={0} y={0} width={240} height={200} fill="url(#emptyFade)" />
          </Mask>
        </Defs>
        <G mask="url(#emptyMask)">
          <Scene />
        </G>
      </Svg>
    </View>
  );
}

/** Illustration + short muted copy for empty list panels. */
export function EmptyState({
  scene,
  title,
  description,
  style,
}: {
  scene: EmptyScene;
  title: string;
  description?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.panel, style]}>
      <EmptyStateIllustration scene={scene} label={title} />
      <Typography variant="body" style={styles.title}>
        {title}
      </Typography>
      {description ? (
        <Typography variant="body" themeColor="textSecondary" style={styles.description}>
          {description}
        </Typography>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: "100%",
    maxWidth: 240,
    aspectRatio: 6 / 5,
    alignSelf: "center",
  },
  panel: {
    alignItems: "center",
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
  },
  title: {
    textAlign: "center",
  },
  description: {
    textAlign: "center",
    maxWidth: 320,
  },
});
