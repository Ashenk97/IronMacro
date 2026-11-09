import { useEffect, useRef } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";

export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  if (Platform.OS === "web") return <WebSkeleton style={style} />;
  return <NativeSkeleton style={style} />;
}

function WebSkeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const ref = useRef<{ classList?: { add: (name: string) => void } } | null>(null);
  useEffect(() => {
    ref.current?.classList?.add("iron-skeleton");
  }, []);
  return (
    <View
      ref={ref as never}
      style={[{ backgroundColor: theme.backgroundSelected, overflow: "hidden" }, style]}
    />
  );
}

function NativeSkeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const travel = useSharedValue(0);
  useEffect(() => {
    travel.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1, false);
  }, [travel]);
  const band = useAnimatedStyle(() => ({
    transform: [{ translateX: travel.value * 360 - 140 }],
  }));

  return (
    <View style={[{ backgroundColor: theme.backgroundSelected, overflow: "hidden" }, style]}>
      <Animated.View pointerEvents="none" style={[styles.band, band]}>
        <View style={[styles.shade, { opacity: 0.15 }]} />
        <View style={[styles.shade, { opacity: 0.55 }]} />
        <View style={[styles.shade, { opacity: 0.15 }]} />
      </Animated.View>
    </View>
  );
}

export function SkeletonCircle({ size }: { size: number }) {
  return <Skeleton style={{ width: size, height: size, borderRadius: size / 2 }} />;
}

export function DataCardSkeleton() {
  const theme = useTheme();
  return (
    <View
      accessibilityElementsHidden
      style={[styles.card, { backgroundColor: theme.backgroundElement }]}
    >
      <SkeletonCircle size={40} />
      <View style={styles.copy}>
        <Skeleton style={styles.title} />
        <Skeleton style={styles.detail} />
      </View>
    </View>
  );
}

export function DataListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, index) => (
        <DataCardSkeleton key={index} />
      ))}
    </View>
  );
}

export function FigurePairSkeleton() {
  return (
    <View accessibilityLabel="Loading the past 7 days" style={styles.figures}>
      {["Front", "Back"].map((title) => (
        <View key={title} style={styles.figureColumn} accessibilityElementsHidden>
          <Skeleton style={styles.caption} />
          <Skeleton style={styles.figure} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 120,
    flexDirection: "row",
  },
  shade: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  card: {
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  copy: {
    flex: 1,
    gap: Spacing.one,
  },
  title: {
    height: 14,
    width: "58%",
    borderRadius: 6,
  },
  detail: {
    height: 12,
    width: "74%",
    borderRadius: 6,
  },
  figures: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.three,
  },
  figureColumn: {
    alignItems: "center",
    gap: Spacing.two,
  },
  caption: {
    width: 48,
    height: 14,
    borderRadius: 6,
  },
  figure: {
    width: 140,
    height: 280,
    borderRadius: 28,
  },
});
