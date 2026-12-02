import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { ThemedText } from "@/components/themed-text";
import { elevatedSurface, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { useAppTheme, type ThemePreference } from "@/lib/app-theme";

const OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

const spring = { damping: 28, stiffness: 380 };
const TRACK_PAD = Spacing.one;

export function ThemeSwitcher() {
  const theme = useTheme();
  const { preference, setPreference } = useAppTheme();
  const innerWidth = useSharedValue(0);
  const index = useSharedValue(OPTIONS.findIndex((option) => option.id === preference));

  useEffect(() => {
    const next = OPTIONS.findIndex((option) => option.id === preference);
    index.value = withSpring(next < 0 ? 2 : next, spring);
  }, [index, preference]);

  const pillStyle = useAnimatedStyle(() => {
    const width = innerWidth.value > 0 ? innerWidth.value / OPTIONS.length : 0;
    return {
      width,
      transform: [{ translateX: index.value * width }],
    };
  });

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Theme"
      onLayout={(event) => {
        innerWidth.value = Math.max(0, event.nativeEvent.layout.width - TRACK_PAD * 2);
      }}
      style={[styles.track, elevatedSurface(theme)]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.pill, { backgroundColor: theme.background, borderColor: theme.border }, pillStyle]}
      />
      {OPTIONS.map((option) => {
        const selected = preference === option.id;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => setPreference(option.id)}
            style={styles.option}
          >
            <ThemedText
              type="small"
              compact
              style={{ color: selected ? theme.text : theme.textSecondary, textAlign: "center" }}
            >
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    padding: TRACK_PAD,
    overflow: "hidden",
  },
  pill: {
    position: "absolute",
    top: TRACK_PAD,
    bottom: TRACK_PAD,
    left: TRACK_PAD,
    borderRadius: 999,
    borderWidth: 1,
  },
  option: {
    flex: 1,
    zIndex: 1,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
  },
});
