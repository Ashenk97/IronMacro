import { StyleSheet, Text, View } from "react-native";

import { AppFonts } from "@/constants/typography";
import { useTheme } from "@/hooks/use-theme";

/** Ultra-minimal monochrome PR chip using the single accent color. */
export function PrBadge({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.badge, { borderColor: theme.accent }]}>
      <Text
        maxFontSizeMultiplier={1.15}
        style={[styles.text, { color: theme.accent, fontFamily: AppFonts.mono.medium }]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: "flex-start",
  },
  text: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    fontVariant: ["tabular-nums"],
  },
});
