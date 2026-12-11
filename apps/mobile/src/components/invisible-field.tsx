import { brand } from "@ironmacro/config";
import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { AppFonts, FontScaleCap } from "@/constants/typography";
import { useTheme } from "@/hooks/use-theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

const ACCENT = brand.color.accent;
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
        maxFontSizeMultiplier={FontScaleCap.label}
        style={[
          styles.label,
          { color: theme.textSecondary, fontFamily: AppFonts.sans.medium, transformOrigin: "left top" },
          labelStyle,
        ]}
      >
        {label}
      </Animated.Text>
      <TextInput
        {...props}
        value={value}
        accessibilityLabel={props.accessibilityLabel ?? label}
        maxFontSizeMultiplier={props.maxFontSizeMultiplier ?? FontScaleCap.body}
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
            fontFamily: AppFonts.sans.medium,
            color: theme.text,
            borderBottomColor: focused ? ACCENT : scheme === "dark" ? "#3f3f46" : "#d4d4d8",
            fontVariant:
              props.keyboardType === "decimal-pad" || props.keyboardType === "number-pad"
                ? ["tabular-nums"]
                : undefined,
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
