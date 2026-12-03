import { hasCompletedTour, MICRO_TOURS } from "@ironmacro/db";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Typography } from "@/components/typography";
import { useMicroTour } from "@/components/tour/mobile-core-tour";
import { AppFonts } from "@/constants/typography";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/lib/auth-context";
import { loadCompletedTours, resetMicroTours, subscribeCompletedTours } from "@/lib/completed-tours";

export function TutorialsGuides() {
  const theme = useTheme();
  const launch = useMicroTour();
  const { status } = useAuth();
  const signedIn = status === "signed-in";
  const [completed, setCompleted] = useState<string[]>([]);
  const [available, setAvailable] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const result = await loadCompletedTours();
      if (cancelled) return;
      setAvailable(result.available);
      setCompleted(result.completed);
    }
    void refresh();
    const unsubscribe = subscribeCompletedTours(() => void refresh());
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [signedIn]);

  const anyComplete = MICRO_TOURS.some((tour) => hasCompletedTour(completed, tour.id));

  return (
    <View style={[styles.card, { borderColor: theme.border }]}>
      <Typography variant="label" themeColor="textSecondary">
        Tutorials & guides
      </Typography>
      <ThemedText type="small" themeColor="textSecondary">
        {signedIn && available
          ? "Replay any guide. Reset clears these four only."
          : signedIn
            ? "Completion can’t be read from this profile yet."
            : "Sign in to keep completion on your profile. Replay still opens the guide."}
      </ThemedText>
      {MICRO_TOURS.map((tour) => {
        const done = available && hasCompletedTour(completed, tour.id);
        return (
          <View key={tour.id} style={[styles.row, { borderTopColor: theme.border }]}>
            <View style={styles.copy}>
              <ThemedText type="smallBold">{tour.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {tour.summary}
              </ThemedText>
              <ThemedText type="small" style={styles.status}>
                {done ? "Completed" : "Not completed"}
              </ThemedText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Replay ${tour.title}`}
              onPress={() => launch(tour.id)}
              style={[styles.replay, { borderColor: theme.border }]}
            >
              <ThemedText type="small">Replay</ThemedText>
            </Pressable>
          </View>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reset all tutorials"
        disabled={!signedIn || !available || !anyComplete || resetting}
        onPress={() => {
          setResetting(true);
          void resetMicroTours().finally(() => setResetting(false));
        }}
        style={{ opacity: !signedIn || !available || !anyComplete || resetting ? 0.4 : 1 }}
      >
        <ThemedText type="small" style={styles.reset}>
          Reset all tutorials
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: Spacing.three,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
  },
  copy: {
    flex: 1,
    gap: Spacing.one,
  },
  status: {
    fontFamily: AppFonts.mono.medium,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    fontSize: 10,
  },
  replay: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  reset: {
    fontFamily: AppFonts.mono.medium,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    fontSize: 11,
  },
});
