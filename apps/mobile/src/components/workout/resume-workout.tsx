import { resumeWorkoutMessage } from "@ironmacro/db";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useWorkoutCheckpoint } from "@/hooks/use-workout-checkpoint";
import { useTheme } from "@/hooks/use-theme";
import { asyncWorkoutStorage } from "@/lib/workout-checkpoint-storage";

export function ResumeWorkout() {
  const theme = useTheme();
  const { offer, resume, discard } = useWorkoutCheckpoint(asyncWorkoutStorage);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!offer) return;
    const update = () => setNow(Date.now());
    update();
    if (!offer.session.rest.running) return;
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [offer]);

  if (!offer || now === 0) return null;

  return (
    <View style={styles.backdrop}>
      <View
        accessibilityViewIsModal
        style={[styles.card, { backgroundColor: theme.background, borderColor: theme.backgroundSelected }]}
      >
        <ThemedText type="subtitle">Resume Workout</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {resumeWorkoutMessage(offer, now)}
        </ThemedText>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Resume workout"
            onPress={() => {
              resume();
              router.push("/workout");
            }}
            style={[styles.primary, { backgroundColor: theme.text }]}
          >
            <ThemedText type="small" style={{ color: theme.background }}>
              Resume workout
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Discard workout"
            onPress={discard}
            style={[styles.secondary, { borderColor: theme.text }]}
          >
            <ThemedText type="small">Discard</ThemedText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    zIndex: 50,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.four,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  card: {
    width: "100%",
    maxWidth: 420,
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Spacing.four,
    padding: Spacing.four,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  primary: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  secondary: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
