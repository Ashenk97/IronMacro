import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";

import { AppFonts, FontScaleCap } from "@/constants/typography";
import { useTheme } from "@/hooks/use-theme";

type MeasureSize = "lg" | "md" | "sm";

const FIGURE: Record<MeasureSize, TextStyle> = {
  lg: { fontSize: 28, lineHeight: 32, letterSpacing: -1.1 },
  md: { fontSize: 20, lineHeight: 24, letterSpacing: -0.6 },
  sm: { fontSize: 16, lineHeight: 20, letterSpacing: -0.4 },
};

/** Large mono figure paired with a tiny uppercase geometric unit — no colon or parentheses. */
export function Measure({
  value,
  unit,
  size = "lg",
  compact = false,
  style,
  figureStyle,
}: {
  value: string | number;
  unit: string;
  size?: MeasureSize;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  figureStyle?: StyleProp<TextStyle>;
}) {
  const theme = useTheme();
  const cap = compact ? FontScaleCap.compact : FontScaleCap.numeric;

  return (
    <View style={[styles.row, style]} accessibilityLabel={`${value} ${unit}`}>
      <Text
        maxFontSizeMultiplier={cap}
        style={[
          styles.figure,
          FIGURE[size],
          { color: theme.text, fontFamily: AppFonts.mono.bold },
          figureStyle,
        ]}
      >
        {value}
      </Text>
      <Text
        maxFontSizeMultiplier={FontScaleCap.compact}
        style={[styles.unit, { color: theme.textSecondary, fontFamily: AppFonts.sans.semiBold }]}
      >
        {unit}
      </Text>
    </View>
  );
}

export function MeasureRow({
  items,
  size = "sm",
  compact = false,
  style,
}: {
  items: readonly { value: string | number; unit: string }[];
  size?: MeasureSize;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.stack, style]}>
      {items.map((item, index) => (
        <Measure key={`${item.unit}-${index}`} value={item.value} unit={item.unit} size={size} compact={compact} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  stack: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: 12,
    rowGap: 4,
  },
  figure: {
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  unit: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    fontWeight: "600",
  },
});
