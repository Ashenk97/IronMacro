import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { useTheme } from "@/hooks/use-theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

const ACCENT = "#466EFF";
const spring = { damping: 32, stiffness: 420 };

type InvisibleFieldProps = Omit<TextInputProps, "placeholder" | "placeholderTextColor"> & {
  label: string;
};

export function InvisibleField({ label, value, onFocus, onBlur, style, ...props }: InvisibleFieldProps) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const [focused, setFocused] = useState(false);
  const text = typeof value === "string" ? value : "";
  const floated = text.length > 0;
  const progress = useSharedValue(floated ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(floated ? 1 : 0, spring);
  }, [floated, progress]);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(progress.value, [0, 1], [22, 0]) },
      { scale: interpolate(progress.value, [0, 1], [1, 0.72]) },
    ],
  }));

  return (
    <View style={[styles.wrap, style]}>
      <Animated.Text
        pointerEvents="none"
        style={[styles.label, { color: theme.textSecondary, transformOrigin: "left top" }, labelStyle]}
      >
        {label}
      </Animated.Text>
      <TextInput
        {...props}
        value={value}
        accessibilityLabel={props.accessibilityLabel ?? label}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          {
            color: theme.text,
            borderBottomColor: focused ? ACCENT : scheme === "dark" ? "#3f3f46" : "#d4d4d8",
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: 18,
  },
  label: {
    position: "absolute",
    left: 0,
    top: 0,
    fontSize: 16,
  },
  input: {
    fontSize: 16,
    paddingTop: 4,
    paddingBottom: 8,
    paddingHorizontal: 0,
    backgroundColor: "transparent",
    borderWidth: 0,
    borderRadius: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
