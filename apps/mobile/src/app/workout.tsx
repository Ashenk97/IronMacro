import { FlashList } from "@shopify/flash-list";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { InvisibleField } from "@/components/invisible-field";
import { DataListSkeleton } from "@/components/skeleton";
import { BarbellLoader } from "@/components/workout/barbell-loader";
import { ExerciseRow } from "@/components/workout/exercise-row";
import { MuscleHeatmap } from "@/components/workout/muscle-heatmap";
import { SetBlockBoard, SetBlockPerform } from "@/components/workout/set-block-board";
import { SwipeRow } from "@/components/swipe-row";
import { ThemedText } from "@/components/themed-text";
import { BottomTabInset, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { readCachedExercises, syncExerciseCatalog } from "@/lib/exercise-catalog";
import { searchExercises, type MasterExercise } from "@/lib/exercise-search";
import { useSetBlocks } from "@ironmacro/db";
import { lightImpact } from "@/lib/haptics";
import {
  deleteWorkoutSet,
  loadTodayWorkout,
  saveWorkoutSet,
  startWorkoutSync,
  type LoggedSet,
  type SyncReport,
} from "@/lib/workout-sync/service";
import { workoutSyncLabel } from "@/lib/workout-sync/status";

export default function WorkoutScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [catalog, setCatalog] = useState<MasterExercise[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [sets, setSets] = useState<LoggedSet[]>([]);
  const [report, setReport] = useState<SyncReport | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const setsRevision = useRef(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const cached = await readCachedExercises();
      if (!cancelled && cached.length > 0) {
        setCatalog(cached);
        setLoading(false);
      }
      try {
        const fresh = await syncExerciseCatalog();
        if (!cancelled) setCatalog(fresh);
      } catch (error) {
        if (!cancelled) {
          setSyncError(error instanceof Error ? error.message : "Could not refresh exercises");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const revision = ++setsRevision.current;
    void loadTodayWorkout()
      .then((rows) => {
        if (!cancelled && revision === setsRevision.current) setSets([...rows].reverse());
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setSaveError(error instanceof Error ? error.message : "Could not open the workout log.");
        }
      });
    return startWorkoutSync((next) => {
      if (!cancelled) setReport(next);
    });
  }, []);

  const syncLabel = report
    ? workoutSyncLabel({
        sets: sets.length,
        unsyncedSets: report.unsyncedSets,
        errors: report.errors,
        status: report.status,
      })
    : null;
  const results = useMemo(() => searchExercises(catalog, query), [catalog, query]);
  const tabInset = Platform.OS === "web" ? Spacing.three : BottomTabInset;
  const tabBarOffset = Platform.OS === "web" ? 86 : 0;

  const chooseExercise = useCallback((exercise: MasterExercise) => {
    useSetBlocks.getState().addExercise({ exerciseId: exercise.id, name: exercise.name });
  }, []);

  function duplicateSet(set: LoggedSet) {
    lightImpact();
    void saveWorkoutSet({
      exerciseId: set.exerciseId,
      exerciseName: set.exerciseName,
      weightKg: set.weightKg,
      reps: set.reps,
    })
      .then((saved) => {
        setsRevision.current += 1;
        setSets((current) => {
          const index = current.findIndex((row) => row.id === set.id);
          const next = current.filter((row) => row.id !== saved.set.id);
          next.splice(index + 1, 0, saved.set);
          return next;
        });
        setSaveError(null);
      })
      .catch((error: unknown) => {
        setSaveError(error instanceof Error ? error.message : "Could not copy that set.");
      });
  }

  function removeSet(set: LoggedSet) {
    lightImpact();
    let index = -1;
    setSets((current) => {
      index = current.findIndex((row) => row.id === set.id);
      return current.filter((row) => row.id !== set.id);
    });
    void deleteWorkoutSet(set.id).catch((error: unknown) => {
      setSets((current) => {
        if (current.some((row) => row.id === set.id)) return current;
        const next = [...current];
        next.splice(Math.max(index, 0), 0, set);
        return next;
      });
      setSaveError(error instanceof Error ? error.message : "Could not delete that set.");
    });
  }

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: theme.background, paddingTop: insets.top + tabBarOffset },
      ]}>
      <View style={styles.header}>
        <ThemedText type="subtitle">Log</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {sets.length === 0
            ? "No sets yet"
            : sets.length === 1
              ? "1 set this session"
              : `${sets.length} sets this session`}
        </ThemedText>
        {syncLabel ? (
          <ThemedText type="small" themeColor="textSecondary">
            {syncLabel}
          </ThemedText>
        ) : null}
      </View>

      <BarbellLoader />
      <SetBlockBoard />

      {sets.length > 0 ? (
        <View style={styles.sets}>
          <ThemedText type="smallBold" style={styles.setsTitle}>
            Today's sets
          </ThemedText>
          {sets.map((set) => (
            <SwipeRow key={set.id} onDelete={() => removeSet(set)} onDuplicate={() => duplicateSet(set)}>
              <View style={[styles.setRow, { backgroundColor: theme.backgroundElement }]}>
                <ThemedText type="smallBold">{set.exerciseName}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Set {set.setNumber} · {set.weightKg} kg × {set.reps}
                </ThemedText>
              </View>
            </SwipeRow>
          ))}
        </View>
      ) : null}

      <InvisibleField
        label="Search exercises"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        style={styles.search}
      />

      {syncError ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
          {syncError}. Search is using the catalog already on this device.
        </ThemedText>
      ) : null}
      {saveError ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
          {saveError}
        </ThemedText>
      ) : null}

      <View style={styles.list}>
        {loading ? (
          <DataListSkeleton />
        ) : (
          <FlashList
            data={results}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <ExerciseRow
                exercise={item}
                selected={false}
                onPress={chooseExercise}
              />
            )}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={<MuscleHeatmap />}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
                {catalog.length === 0
                  ? "No exercises on this device yet. They download from master_exercises once, then search stays here."
                  : `No exercises match “${query.trim()}”.`}
              </ThemedText>
            }
          />
        )}
      </View>

      <SetBlockPerform
        onLogged={(rows) => {
          setsRevision.current += 1;
          setSets([...rows].reverse());
        }}
      />
      <View style={{ height: insets.bottom + tabInset }} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    gap: Spacing.one,
  },
  search: {
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
  },
  sets: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  setsTitle: {
    paddingHorizontal: Spacing.one,
  },
  setRow: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    gap: Spacing.one,
  },
  note: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  empty: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
});
