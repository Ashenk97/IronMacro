import { useCallback, useRef, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SymbolView } from "expo-symbols";

import { swipeDecision, type SwipeDecision } from "@/components/swipe-action";
import { ThemedText } from "@/components/themed-text";
import { useTheme } from "@/hooks/use-theme";

const spring = { damping: 28, stiffness: 320 };

export function SwipeRow({
  children,
  onDelete,
  onDuplicate,
}: {
  children: ReactNode;
  onDelete: () => void;
  onDuplicate?: () => void;
}) {
  const theme = useTheme();
  const translateX = useSharedValue(0);
  const rowWidth = useSharedValue(0);
  const deleteRef = useRef(onDelete);
  const duplicateRef = useRef(onDuplicate);
  deleteRef.current = onDelete;
  duplicateRef.current = onDuplicate;

  const apply = useCallback((decision: SwipeDecision) => {
    if (decision === "delete") deleteRef.current();
    if (decision === "duplicate") duplicateRef.current?.();
  }, []);

  const canDuplicate = onDuplicate != null;
  const gesture = Gesture.Pan()
    .activeOffsetX([-16, 16])
    .failOffsetY([-14, 14])
    .onUpdate((event) => {
      const width = rowWidth.value;
      const limit = width > 0 ? width : 0;
      const next = event.translationX;
      const max = canDuplicate ? limit : 0;
      translateX.value = Math.min(max, Math.max(-limit, next));
    })
    .onEnd(() => {
      const decision = swipeDecision(translateX.value, rowWidth.value, canDuplicate);
      if (decision === "delete") {
        translateX.value = withTiming(-rowWidth.value, { duration: 160 }, (finished) => {
          if (finished) runOnJS(apply)("delete");
        });
        return;
      }
      if (decision === "duplicate") {
        translateX.value = withSpring(0, spring);
        runOnJS(apply)("duplicate");
        return;
      }
      translateX.value = withSpring(0, spring);
    });

  const faceStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));
  const trashStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-48, -12], [1, 0], Extrapolation.CLAMP),
  }));

  return (
    <View
      style={styles.frame}
      onLayout={(event) => {
        rowWidth.value = event.nativeEvent.layout.width;
      }}
    >
      <View style={styles.deleteUnderlay}>
        <Animated.View style={trashStyle}>
          <SymbolView
            name={{ ios: "trash.fill", android: "delete", web: "delete" }}
            size={22}
            tintColor="#ffffff"
          />
        </Animated.View>
      </View>
      {onDuplicate ? (
        <View style={[styles.copyUnderlay, { backgroundColor: theme.text }]}>
          <ThemedText type="smallBold" style={styles.copyLabel}>
            Copy
          </ThemedText>
        </View>
      ) : null}
      <GestureDetector gesture={gesture}>
        <Animated.View style={faceStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: "hidden",
    borderRadius: 16,
  },
  deleteUnderlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "flex-end",
    justifyContent: "center",
    paddingRight: 20,
    backgroundColor: "#dc2626",
  },
  copyUnderlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "flex-start",
    justifyContent: "center",
    paddingLeft: 20,
  },
  copyLabel: {
    color: "#ffffff",
  },
});
