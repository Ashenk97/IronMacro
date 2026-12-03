import { microTourById, type MicroTourId } from "@ironmacro/db";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";

import { useMicroTour } from "@/components/tour/mobile-core-tour";

/** 18px hairline control. Opening a guide does not write profile or training data. */
export function TourHelpButton({ tourId }: { tourId: MicroTourId }) {
  const launch = useMicroTour();
  const tour = microTourById(tourId);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Guide: ${tour.title}`}
      onPress={() => launch(tourId)}
      style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
    >
      {({ pressed }) => <Text style={[styles.mark, pressed ? styles.markPressed : null]}>?</Text>}
    </Pressable>
  );
}

/** Same mark, for a screen that has no module guide of its own. */
export function TutorialsMark() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Tutorials and guides"
      onPress={() => router.navigate("/")}
      style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
    >
      {({ pressed }) => <Text style={[styles.mark, pressed ? styles.markPressed : null]}>?</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#27272A",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    borderColor: "#3F3F46",
  },
  mark: {
    color: "#71717A",
    fontSize: 11,
    lineHeight: 13,
  },
  markPressed: {
    color: "#FFFFFF",
  },
});
