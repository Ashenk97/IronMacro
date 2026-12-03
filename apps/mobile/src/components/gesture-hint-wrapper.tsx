import { useEffect, type ReactNode, type RefObject } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, type GestureType } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  withSequence,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { SymbolView } from "expo-symbols";

import { useTheme } from "@/hooks/use-theme";
import { SWIPE_HINT_DELAY_MS, SWIPE_HINT_NUDGE_PX, swipeHintAllowed } from "@/lib/swipe-hint";
import {
  currentSwipeHintCount,
  readSwipeHintCount,
  recordSwipeHintPeek,
  subscribeSwipeHintDismiss,
} from "@/lib/swipe-hint-storage";

const hintSpring = { damping: 18, stiffness: 70, mass: 0.85 };

export function GestureHintWrapper({
  children,
  enabled,
  revealDuplicate,
  translateX,
  interacting,
  gesture,
}: {
  children: ReactNode;
  enabled: boolean;
  revealDuplicate: boolean;
  translateX: SharedValue<number>;
  interacting: RefObject<boolean>;
  gesture: GestureType;
}) {
  const theme = useTheme();

  useEffect(() => {
    if (!enabled || !revealDuplicate) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let peeking = false;

    const unsubscribe = subscribeSwipeHintDismiss(() => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (!peeking) return;
      peeking = false;
      if (interacting.current) {
        cancelAnimation(translateX);
        return;
      }
      translateX.value = withSpring(0, hintSpring);
    });

    void readSwipeHintCount().then((count) => {
      if (cancelled || !swipeHintAllowed(count)) return;
      timer = setTimeout(() => {
        const latest = currentSwipeHintCount() ?? count;
        if (cancelled || interacting.current || !swipeHintAllowed(latest)) return;
        peeking = true;
        translateX.value = withSequence(
          withSpring(SWIPE_HINT_NUDGE_PX, hintSpring),
          withSpring(0, hintSpring),
        );
        void recordSwipeHintPeek(latest);
      }, SWIPE_HINT_DELAY_MS);
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [enabled, interacting, revealDuplicate, translateX]);

  const faceStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));
  const duplicateStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <View>
      {revealDuplicate ? (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.duplicate, duplicateStyle, { backgroundColor: theme.background }]}>
          <SymbolView
            name={{ ios: "plus.square.on.square", android: "content_copy", web: "content_copy" }}
            size={20}
            tintColor={theme.accent}
          />
        </Animated.View>
      ) : null}
      <GestureDetector gesture={gesture}>
        <Animated.View style={faceStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  duplicate: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "flex-start",
    justifyContent: "center",
    paddingLeft: 8,
  },
});
