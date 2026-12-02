import { GlassView, isGlassEffectAPIAvailable } from "expo-glass-effect";
import { useEffect } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppFonts } from "@/constants/typography";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { successNotification } from "@/lib/haptics";

export function PrToast({
  message,
  visible,
  onHide,
}: {
  message: string | null;
  visible: boolean;
  onHide: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const translateY = useSharedValue(-120);
  const opacity = useSharedValue(0);
  const glass = Platform.OS === "ios" && isGlassEffectAPIAvailable();

  useEffect(() => {
    if (!visible || !message) return;
    successNotification();
    translateY.value = withTiming(0, { duration: 280 });
    opacity.value = withTiming(1, { duration: 220 });
    const timer = setTimeout(() => {
      opacity.value = withTiming(0, { duration: 220 });
      translateY.value = withTiming(-120, { duration: 280 }, (finished) => {
        if (finished) runOnJS(onHide)();
      });
    }, 2200);
    return () => clearTimeout(timer);
  }, [message, onHide, opacity, translateY, visible]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  if (!message) return null;

  const body = (
    <View style={styles.copy}>
      <Text style={[styles.eyebrow, { color: theme.accent, fontFamily: AppFonts.sans.semiBold }]}>Personal record</Text>
      <Text style={[styles.message, { color: theme.text, fontFamily: AppFonts.mono.bold }]}>{message}</Text>
    </View>
  );

  return (
    <Animated.View pointerEvents="none" style={[styles.host, { top: insets.top + Spacing.two }, style]}>
      {glass ? (
        <GlassView style={[styles.toast, { borderColor: theme.border }]} glassEffectStyle="regular">
          {body}
        </GlassView>
      ) : (
        <View style={[styles.toast, styles.fallback, { borderColor: theme.border, backgroundColor: "rgba(10,10,10,0.88)" }]}>
          {body}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    left: Spacing.three,
    right: Spacing.three,
    zIndex: 80,
  },
  toast: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    overflow: "hidden",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  fallback: {
    shadowOpacity: 0,
  },
  copy: {
    gap: 4,
  },
  eyebrow: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  message: {
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: 0.4,
    fontVariant: ["tabular-nums"],
  },
});
