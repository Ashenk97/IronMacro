import { FlashList } from "@shopify/flash-list";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { withScreenBoundary } from "@/components/screen-boundary";
import { InvisibleField } from "@/components/invisible-field";
import { DataListSkeleton } from "@/components/skeleton";
import { BarbellLoader } from "@/components/workout/barbell-loader";
import { ExerciseRow } from "@/components/workout/exercise-row";
import { CustomExerciseCreator } from "@/components/workout/custom-exercise-creator";
import { TelemetryExport } from "@/components/workout/telemetry-card";
import { MuscleHeatmap } from "@/components/workout/muscle-heatmap";
import { PrBadge } from "@/components/workout/pr-badge";
import { PrToast } from "@/components/workout/pr-toast";
import { SetBlockBoard, SetBlockPerform } from "@/components/workout/set-block-board";
import { SwipeRow } from "@/components/swipe-row";
import { EmptyStateCard } from "@/components/empty-state";
import { Measure } from "@/components/measure";
import { ThemedText } from "@/components/themed-text";
import { Typography } from "@/components/typography";
import { TourTarget } from "@wrack/react-native-tour-guide";

import { ScreenHeading } from "@/components/tour/screen-heading";
import { BottomTabInset, elevatedSurface, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { loadCustomExercises } from "@/lib/custom-exercises";
import { readCachedExercises, syncExerciseCatalog } from "@/lib/exercise-catalog";
import { searchExercises, type MasterExercise } from "@/lib/exercise-search";
import {
  customEquipmentLabel,
  customMuscleLabel,
  estimatedOneRepMax,
  useSandbox,
  useSetBlocks,
  type CustomExercise,
} from "@ironmacro/db";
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

function WorkoutScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [catalog, setCatalog] = useState<MasterExercise[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [sets, setSets] = useState<LoggedSet[]>([]);
  const [report, setReport] = useState<SyncReport | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [prToast, setPrToast] = useState<string | null>(null);
  const [customExercises, setCustomExercises] = useState<CustomExercise[]>([]);
  const [heatRevision, setHeatRevision] = useState(0);
  const setsRevision = useRef(0);
  const sandbox = useSandbox((state) => state.isSandboxMode);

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
  }, [sandbox]);

  const syncLabel = report
    ? workoutSyncLabel({
        sets: sets.length,
        unsyncedSets: report.unsyncedSets,
        errors: report.errors,
        status: report.status,
      })
    : null;
  useEffect(() => {
    void loadCustomExercises().then(setCustomExercises).catch(() => setCustomExercises([]));
  }, []);

  const results = useMemo(
    () => searchExercises([...customExercises.map(asCatalogExercise), ...catalog], query),
    [catalog, customExercises, query],
  );
  const tabInset = BottomTabInset;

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
        setHeatRevision((current) => current + 1);
        setSets((current) => {
          const index = current.findIndex((row) => row.id === set.id);
          const next = current.filter((row) => row.id !== saved.set.id);
          next.splice(index + 1, 0, saved.set);
          return next;
        });
        if (saved.set.prBadge) setPrToast(saved.set.prBadge);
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
    void deleteWorkoutSet(set.id)
      .then(() => setHeatRevision((current) => current + 1))
      .catch((error: unknown) => {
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
        { backgroundColor: theme.background, paddingTop: insets.top },
      ]}>
      <View style={styles.header}>
      <ScreenHeading tours={["tour_superset_grouping", "tour_1rm_matrix", "tour_barbell_loader"]}>
        <Typography variant="title">Train</Typography>
        <Typography variant="numeric" themeColor="textSecondary" style={{ fontSize: 14, lineHeight: 20 }}>
          {sets.length === 0
            ? "No sets yet"
            : sets.length === 1
              ? "1 set this session"
              : `${sets.length} sets this session`}
        </Typography>
        {syncLabel ? (
          <ThemedText type="small" themeColor="textSecondary" testID="workout-sync-status" accessibilityLabel={syncLabel}>
            {syncLabel}
          </ThemedText>
        ) : null}
      </ScreenHeading>
      </View>
      <SessionOneRm sets={sets} />

      <BarbellLoader />
      <SetBlockBoard />

      {sets.length > 0 ? (
        <View style={styles.sets}>
          <View style={styles.summaryTitle}>
            <ThemedText type="smallBold" style={styles.setsTitle}>
              Today's sets
            </ThemedText>
            <TelemetryExport sets={sets} />
          </View>
          {sets.map((set, index) => (
            <SwipeRow
              key={set.id}
              hint={index === 0}
              onDelete={() => removeSet(set)}
              onDuplicate={() => duplicateSet(set)}>
              <View testID="workout-set-row" style={[styles.setRow, elevatedSurface(theme)]}>
                <View style={styles.setTitleRow}>
                  <ThemedText type="smallBold" compact>
                    {set.exerciseName}
                  </ThemedText>
                  {set.prBadge ? <PrBadge label={set.prBadge} /> : null}
                </View>
                <View style={styles.setMeasures}>
                  <Typography variant="label" themeColor="textSecondary" compact>
                    Set {set.setNumber}
                  </Typography>
                  <Measure value={set.weightKg} unit="kg" size="md" compact />
                  <Measure value={set.reps} unit="reps" size="md" compact />
                </View>
              </View>
            </SwipeRow>
          ))}
        </View>
      ) : null}

      <CustomExerciseCreator onChange={setCustomExercises} />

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
            ListHeaderComponent={<MuscleHeatmap revision={heatRevision} />}
            ListEmptyComponent={
              <EmptyStateCard
                scene="empty-search"
                headline={catalog.length === 0 ? "No exercises cached" : "No matches"}
                description={
                  catalog.length === 0
                    ? "They download from master_exercises once, then search stays here."
                    : `No exercises match “${query.trim()}”.`
                }
                actionLabel="+ Try another search"
                entryLabel="Search"
                entryPlaceholder="Search exercises"
                onSubmit={(value) => setQuery(value)}
                style={styles.empty}
              />
            }
          />
        )}
      </View>

      <SetBlockPerform
        onLogged={(rows, latest) => {
          setsRevision.current += 1;
          setHeatRevision((current) => current + 1);
          setSets([...rows].reverse());
          if (latest?.prBadge) setPrToast(latest.prBadge);
        }}
      />
      <PrToast message={prToast} visible={prToast != null} onHide={() => setPrToast(null)} />
      <View style={{ height: insets.bottom + tabInset }} />
    </View>
  );
}

function SessionOneRm({ sets }: { sets: LoggedSet[] }) {
  let best: LoggedSet | null = null;
  let estimate = 0;
  for (const set of sets) {
    const next = estimatedOneRepMax(set.weightKg, set.reps);
    if (next > estimate) {
      estimate = next;
      best = set;
    }
  }

  return (
    <View style={styles.oneRm}>
      <TourTarget id="tour_1rm_matrix-estimate" style={styles.tourTarget}>
        <ThemedText type="smallBold">{estimate > 0 ? `${estimate} kg e1RM` : "No estimate yet"}</ThemedText>
      </TourTarget>
      <TourTarget id="tour_1rm_matrix-source" style={styles.tourTarget}>
        <ThemedText type="small" themeColor="textSecondary">
          {best ? `From ${best.exerciseName}: ${best.weightKg} kg × ${best.reps}` : "Log a working set to fill the estimate."}
        </ThemedText>
      </TourTarget>
      <TourTarget id="tour_1rm_matrix-formula" style={styles.tourTarget}>
        <ThemedText type="small" themeColor="textSecondary">
          Epley · weight × (1 + reps / 30)
        </ThemedText>
      </TourTarget>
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
  oneRm: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
  },
  tourTarget: {
    borderRadius: Spacing.three,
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
  summaryTitle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  setRow: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    gap: Spacing.one,
    borderRadius: Spacing.three,
  },
  setTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.two,
  },
  setMeasures: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: Spacing.three,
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

function asCatalogExercise(exercise: CustomExercise): MasterExercise {
  return {
    id: exercise.localId,
    slug: exercise.id,
    name: exercise.name,
    equipment: customEquipmentLabel(exercise.equipment),
    primary_muscles: exercise.shares.map((share) => customMuscleLabel(share.muscleId)),
    default_rep_min: 8,
    default_rep_max: 12,
  };
}

export default withScreenBoundary(WorkoutScreen);
