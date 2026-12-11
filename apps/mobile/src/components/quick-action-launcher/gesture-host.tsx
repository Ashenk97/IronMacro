import { useCallback, useRef, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BottomTabInset } from "@/constants/theme";
import { mediumImpact } from "@/lib/haptics";

import { QuickActionLauncher, type QuickActionLauncherHandle } from "./launcher";

const EDGE_WIDTH = 18;
const SWIPE_THRESHOLD = 56;

/**
 * Global host: left-edge swipe-in or a subtle bottom long-press opens the
 * Quick Action Launcher from any authenticated screen.
 */
export function QuickActionGestureHost({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const launcherRef = useRef<QuickActionLauncherHandle>(null);

  const openLauncher = useCallback(() => {
    mediumImpact();
    launcherRef.current?.open();
  }, []);

  const edgeSwipe = Gesture.Pan()
    .activeOffsetX(12)
    .failOffsetY([-24, 24])
    .onEnd((event) => {
      if (event.translationX >= SWIPE_THRESHOLD || event.velocityX > 650) {
        runOnJS(openLauncher)();
      }
    });

  const longPress = Gesture.LongPress()
    .minDuration(420)
    .onStart(() => {
      runOnJS(openLauncher)();
    });

  return (
    <View style={styles.root}>
      {children}

      <GestureDetector gesture={edgeSwipe}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.edge}
          pointerEvents="box-only"
        />
      </GestureDetector>

      <GestureDetector gesture={longPress}>
        <View
          accessibilityRole="button"
          accessibilityLabel="Open quick action launcher"
          style={[
            styles.longPressZone,
            {
              bottom: Math.max(insets.bottom, 8) + BottomTabInset + 12,
            },
          ]}
          pointerEvents="box-only"
        >
          <View style={styles.hintPill} />
        </View>
      </GestureDetector>

      <QuickActionLauncher ref={launcherRef} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  edge: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: EDGE_WIDTH,
    zIndex: 40,
  },
  longPressZone: {
    position: "absolute",
    alignSelf: "center",
    width: 132,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 40,
  },
  hintPill: {
    width: 96,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#27272A",
    opacity: 0.55,
  },
});
