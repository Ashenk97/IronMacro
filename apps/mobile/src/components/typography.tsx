import { StyleSheet, Text, type TextProps, type TextStyle } from "react-native";

import { ThemeColor } from "@/constants/theme";
import { AppFonts, FontScaleCap, fluidSize, type TypographyVariant } from "@/constants/typography";
import { useTheme } from "@/hooks/use-theme";

export type TypographyProps = TextProps & {
  variant?: TypographyVariant;
  /** Cap accessibility scaling so fixed chrome (numpad keys, Bento cards) stays in bounds. */
  compact?: boolean;
  themeColor?: ThemeColor;
};

function variantStyle(variant: TypographyVariant): TextStyle {
  switch (variant) {
    case "display":
      return {
        fontFamily: AppFonts.sans.semiBold,
        fontSize: fluidSize(28, 8, 40),
        lineHeight: fluidSize(32, 9, 44),
        letterSpacing: -0.6,
      };
    case "title":
      return {
        fontFamily: AppFonts.sans.semiBold,
        fontSize: fluidSize(20, 5.2, 28),
        lineHeight: fluidSize(26, 6.2, 34),
        letterSpacing: -0.4,
      };
    case "body":
      return {
        fontFamily: AppFonts.sans.medium,
        fontSize: fluidSize(15, 4, 17),
        lineHeight: fluidSize(22, 5.2, 26),
      };
    case "label":
      return {
        fontFamily: AppFonts.sans.medium,
        fontSize: fluidSize(11, 2.8, 13),
        lineHeight: fluidSize(14, 3.4, 16),
        letterSpacing: 0.8,
        textTransform: "uppercase",
      };
    case "numeric":
      return {
        fontFamily: AppFonts.mono.bold,
        fontSize: fluidSize(16, 4.2, 22),
        lineHeight: fluidSize(20, 5, 28),
        letterSpacing: -0.4,
        fontVariant: ["tabular-nums"],
      };
  }
}

const SCALE_CAP: Record<TypographyVariant, number> = {
  display: FontScaleCap.display,
  title: FontScaleCap.title,
  body: FontScaleCap.body,
  label: FontScaleCap.label,
  numeric: FontScaleCap.numeric,
};

export function Typography({
  variant = "body",
  compact = false,
  themeColor,
  style,
  maxFontSizeMultiplier,
  ...rest
}: TypographyProps) {
  const theme = useTheme();
  const cap = compact ? FontScaleCap.compact : (maxFontSizeMultiplier ?? SCALE_CAP[variant]);

  return (
    <Text
      maxFontSizeMultiplier={cap}
      style={[{ color: theme[themeColor ?? "text"] }, variantStyle(variant), style]}
      {...rest}
    />
  );
}

/** Shared style tokens for TextInput and other non-Typography text surfaces. */
export const typographyStyles = StyleSheet.create({
  input: {
    fontFamily: AppFonts.sans.medium,
    fontSize: 16,
    fontVariant: ["tabular-nums"],
  },
  mono: {
    fontFamily: AppFonts.mono.medium,
    fontSize: 12,
  },
});
