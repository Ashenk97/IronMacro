import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { BlurUp } from "@/components/blur-up";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import type { CatalogHit } from "@/lib/catalog-cache/types";

export const CatalogRow = memo(function CatalogRow({ hit }: { hit: CatalogHit }) {
  const theme = useTheme();
  const kind = hit.kind === "exercise" ? "Exercise" : hit.kind === "recipe" ? "Recipe" : "Ingredient";

  return (
    <View
      accessibilityRole="text"
      style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
      {hit.imageUrl ? (
        <BlurUp uri={hit.imageUrl} label="" style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, { backgroundColor: theme.backgroundSelected }]} />
      )}
      <View style={styles.copy}>
        <ThemedText type="smallBold">{hit.name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {hit.detail ? `${kind} · ${hit.detail}` : kind}
        </ThemedText>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  copy: {
    flex: 1,
    gap: Spacing.one,
  },
});
