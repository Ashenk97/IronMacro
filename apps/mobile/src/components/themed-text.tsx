import { StyleSheet, Text, type TextProps } from "react-native";

import { Fonts, ThemeColor } from "@/constants/theme";
import { FontScaleCap } from "@/constants/typography";
import { useTheme } from "@/hooks/use-theme";

export type ThemedTextProps = TextProps & {
  type?: "default" | "title" | "small" | "smallBold" | "subtitle" | "link" | "linkPrimary" | "code";
  themeColor?: ThemeColor;
  /** Bound OS font scaling for dense cards and chrome. */
  compact?: boolean;
};

export function ThemedText({
  style,
  type = "default",
  themeColor,
  compact = false,
  maxFontSizeMultiplier,
  ...rest
}: ThemedTextProps) {
  const theme = useTheme();
  const cap =
    maxFontSizeMultiplier ??
    (compact
      ? FontScaleCap.compact
      : type === "title" || type === "subtitle"
        ? FontScaleCap.display
        : type === "code"
          ? FontScaleCap.label
          : FontScaleCap.body);

  return (
    <Text
      maxFontSizeMultiplier={cap}
      style={[{ color: theme[themeColor ?? "text"] }, styles[type], style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  small: {
    fontFamily: Fonts.sans.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  smallBold: {
    fontFamily: Fonts.sans.bold,
    fontSize: 14,
    lineHeight: 20,
  },
  default: {
    fontFamily: Fonts.sans.medium,
    fontSize: 16,
    lineHeight: 24,
  },
  title: {
    fontFamily: Fonts.sans.semiBold,
    fontSize: 48,
    lineHeight: 52,
    letterSpacing: -0.8,
  },
  subtitle: {
    fontFamily: Fonts.sans.semiBold,
    fontSize: 32,
    lineHeight: 44,
    letterSpacing: -0.5,
  },
  link: {
    fontFamily: Fonts.sans.medium,
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    fontFamily: Fonts.sans.medium,
    lineHeight: 30,
    fontSize: 14,
    color: "#3c87f7",
  },
  code: {
    fontFamily: Fonts.mono.medium,
    fontSize: 12,
    letterSpacing: 0.8,
  },
});
