import { TourTarget } from "@wrack/react-native-tour-guide";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Typography, typographyStyles } from "@/components/typography";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { BAR_OPTIONS, formatKg, loadBarbell, type SleevePlate } from "@ironmacro/db";

export function BarbellLoader() {
  const theme = useTheme();
  const [target, setTarget] = useState("100");
  const [barKg, setBarKg] = useState(20);
  const parsed = target.trim() === "" ? null : Number(target);
  const load = parsed == null || Number.isNaN(parsed) ? null : loadBarbell(parsed, barKg);
  const plates = load?.perSide ?? [];

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">Barbell loader</ThemedText>
      <TourTarget id="tour_barbell_loader-target" style={styles.tourTarget}>
      <View style={styles.controls}>
        <TextInput
          accessibilityLabel="Target weight in kilograms"
          value={target}
          onChangeText={setTarget}
          keyboardType="decimal-pad"
          placeholder="100"
          placeholderTextColor={theme.textSecondary}
          maxFontSizeMultiplier={1.2}
          style={[styles.input, typographyStyles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
        />
        <Typography variant="label" themeColor="textSecondary">
          kg
        </Typography>
      </View>
      </TourTarget>
      <TourTarget id="tour_barbell_loader-bar" style={styles.tourTarget}>
      <View style={styles.bars}>
        {BAR_OPTIONS.map((option) => {
          const selected = option.kg === barKg;
          return (
            <Pressable
              key={option.kg}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setBarKg(option.kg)}
              style={[
                styles.barOption,
                { backgroundColor: selected ? theme.text : theme.backgroundElement },
              ]}
            >
              <ThemedText type="small" style={{ color: selected ? theme.background : theme.text }}>
                {option.kg} kg
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      </TourTarget>
      <ThemedText type="small" themeColor="textSecondary">
        {load?.message ?? "Enter a target weight."}
      </ThemedText>
      <TourTarget id="tour_barbell_loader-sleeve" style={styles.tourTarget}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Sleeve plates={plates} />
      </ScrollView>
      </TourTarget>
    </View>
  );
}

function Sleeve({ plates }: { plates: readonly SleevePlate[] }) {
  const left = [...plates].reverse();
  return (
    <View
      accessibilityLabel={
        plates.length
          ? `Each side, from the collar outward: ${plates.map((plate) => `${formatKg(plate.kg)} kg`).join(", ")}.`
          : "Empty sleeve."
      }
      style={styles.sleeve}
    >
      <PlateStack plates={left} />
      <View style={styles.collar} />
      <View style={styles.shaft} />
      <View style={styles.collar} />
      <PlateStack plates={plates} />
    </View>
  );
}

function PlateStack({ plates }: { plates: readonly SleevePlate[] }) {
  return (
    <View style={styles.stack}>
      {plates.map((plate, index) => (
        <View
          key={`${plate.order}-${index}`}
          style={[
            styles.plate,
            {
              backgroundColor: plate.color,
              height: 28 + plate.diameter * 0.55,
              width: 8 + plate.thickness * 3,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  tourTarget: {
    borderRadius: Spacing.three,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  input: {
    width: 96,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  bars: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  barOption: {
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  sleeve: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 96,
    paddingVertical: Spacing.two,
  },
  stack: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  plate: {
    borderRadius: 3,
  },
  collar: {
    width: 8,
    height: 28,
    backgroundColor: "#292524",
  },
  shaft: {
    width: 72,
    height: 12,
    backgroundColor: "#44403c",
  },
});
