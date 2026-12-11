import {
  formatStarterStatus,
  hasCompletedTour,
  MICRO_TOURS,
  useStarterTemplates,
  visibleStarterCounts,
  type StarterTemplateCounts,
} from "@ironmacro/db";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Typography } from "@/components/typography";
import { useMicroTour } from "@/components/tour/mobile-core-tour";
import { AppFonts } from "@/constants/typography";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/lib/auth-context";
import { loadCompletedTours, resetMicroTours, subscribeCompletedTours } from "@/lib/completed-tours";
import { loadStarterActivity } from "@/lib/starter-import";

export function TutorialsGuides() {
  const theme = useTheme();
  const launch = useMicroTour();
  const { status } = useAuth();
  const signedIn = status === "signed-in";
  const [completed, setCompleted] = useState<string[]>([]);
  const [available, setAvailable] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [remoteCounts, setRemoteCounts] = useState<StarterTemplateCounts>({ templatesCount: 0, recipesCount: 0 });
  const split = useStarterTemplates((state) => state.split);
  const batch = useStarterTemplates((state) => state.batch);
  const purgePending = useStarterTemplates((state) => state.purgePending);
  const counts = visibleStarterCounts(
    remoteCounts,
    { split: split != null, recipe: batch != null },
    purgePending,
  );
  const readout = formatStarterStatus(counts);
  const clean = counts.templatesCount + counts.recipesCount === 0;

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

  useEffect(() => {
    let cancelled = false;
    void loadStarterActivity().then((activity) => {
      if (cancelled) return;
      if (activity.purgePending) {
        if (!useStarterTemplates.getState().purgePending) useStarterTemplates.setState({ purgePending: true });
        setRemoteCounts({ templatesCount: 0, recipesCount: 0 });
        return;
      }
      setRemoteCounts(activity.counts);
    });
    return () => {
      cancelled = true;
    };
  }, [split, batch, purgePending, signedIn]);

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
      <View style={styles.starterRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Load starter templates"
          onPress={() => useStarterTemplates.getState().openOffer()}
        >
          <ThemedText type="small" style={styles.reset}>
            LOAD STARTER TEMPLATES
          </ThemedText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clean slate"
          disabled={clean}
          onPress={() => useStarterTemplates.getState().openCleanSlate()}
          style={[styles.clean, clean ? styles.cleanDisabled : null]}
        >
          <Text style={styles.cleanLabel}>CLEAN SLATE</Text>
        </Pressable>
        <Text style={[styles.readout, clean ? styles.readoutClean : null]}>{readout}</Text>
      </View>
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
  starterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.two,
  },
  clean: {
    borderWidth: 1,
    borderColor: "#27272A",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  cleanDisabled: {
    opacity: 0.4,
  },
  cleanLabel: {
    color: "#D4D4D8",
    fontFamily: AppFonts.mono.medium,
    fontSize: 11,
    letterSpacing: 1.4,
  },
  readout: {
    color: "#D4D4D8",
    fontFamily: AppFonts.mono.medium,
    fontSize: 11,
    letterSpacing: 1.2,
    fontVariant: ["tabular-nums"],
  },
  readoutClean: {
    color: "#52525B",
  },
});
