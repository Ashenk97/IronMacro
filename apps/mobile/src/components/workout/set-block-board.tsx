import { TourTarget } from "@wrack/react-native-tour-guide";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import DraggableFlatList, { ScaleDecorator, type RenderItemParams } from "react-native-draggable-flatlist";

import { EmptyStateCard } from "@/components/empty-state";
import { InvisibleField } from "@/components/invisible-field";
import { Measure } from "@/components/measure";
import { ThemedText } from "@/components/themed-text";
import { Typography } from "@/components/typography";
import { lightImpact } from "@/lib/haptics";
import { cancelRestNotification, scheduleRestNotification } from "@/lib/rest-notification";
import { Numpad } from "@/components/workout/numpad";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import {
  saveWorkoutSet,
  loadTodayWorkout,
  type LoggedSet,
} from "@/lib/workout-sync/service";
import {
  boardRows,
  formatRest,
  restTickDelay,
  performView,
  useSetBlocks,
  type BoardRow,
} from "@ironmacro/db";

export function SetBlockBoard() {
  const theme = useTheme();
  const session = useSetBlocks((state) => state.session);
  const setKind = useSetBlocks((state) => state.setKind);
  const bracketWithNext = useSetBlocks((state) => state.bracketWithNext);
  const ungroup = useSetBlocks((state) => state.ungroup);
  const perform = useSetBlocks((state) => state.perform);
  const applyBoardOrder = useSetBlocks((state) => state.applyBoardOrder);
  const addExercise = useSetBlocks((state) => state.addExercise);
  const [name, setName] = useState("");
  const rows = boardRows(session);

  function addNamed() {
    const trimmed = name.trim();
    if (!trimmed) return;
    addExercise({ exerciseId: 0, name: trimmed });
    setName("");
  }

  if (rows.length === 0 && name.length === 0) {
    return (
      <View style={styles.section}>
        <TourTarget id="tour_superset_grouping-blocks" style={styles.tourTarget}>
          <ThemedText type="smallBold">Set blocks</ThemedText>
        </TourTarget>
        <TourTarget id="tour_superset_grouping-exercises" style={styles.tourTarget}>
        <EmptyStateCard
          scene="empty-workout"
          headline="No sets logged"
          description="Name your first exercise to open a set block. Drag exercises together later to bracket a superset."
          actionLabel="+ Add first exercise"
          entryLabel="Exercise"
          entryPlaceholder="Barbell squat"
          onSubmit={(value) => {
            addExercise({ exerciseId: 0, name: value });
            setName("");
          }}
          style={{ paddingVertical: Spacing.two }}
        />
        </TourTarget>
        <TourTarget id="tour_superset_grouping-group" style={styles.tourTarget}>
          <ThemedText type="small" themeColor="textSecondary">
            Group with next brackets two blocks into one superset. Ungroup splits them again.
          </ThemedText>
        </TourTarget>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <TourTarget id="tour_superset_grouping-blocks" style={styles.tourTarget}>
        <ThemedText type="smallBold">Set blocks</ThemedText>
      </TourTarget>
      <TourTarget id="tour_superset_grouping-exercises" style={styles.tourTarget}>
        <InvisibleField label="Add an exercise" value={name} onChangeText={setName} onSubmitEditing={addNamed} />
      </TourTarget>
      <View style={{ height: Math.min(320, Math.max(88, rows.length * 64)) }}>
        <DraggableFlatList
          data={rows}
          keyExtractor={(item) => item.key}
          onDragEnd={({ data }) => applyBoardOrder(data)}
          containerStyle={styles.list}
          renderItem={(params) => (
            <BoardRowView
              params={params}
              onPerform={perform}
              onKind={setKind}
              onBracket={bracketWithNext}
              onUngroup={ungroup}
              canBracket={
                params.item.type === "block" &&
                session.blocks.findIndex((block) => block.id === params.item.blockId) < session.blocks.length - 1
              }
              kind={session.blocks.find((block) => block.id === params.item.blockId)?.kind ?? "straight"}
              name={
                session.blocks
                  .flatMap((block) => block.exercises)
                  .find((exercise) => exercise.id === params.item.exerciseKey)?.name ?? ""
              }
            />
          )}
        />
      </View>
      <TourTarget id="tour_superset_grouping-group" style={styles.tourTarget}>
        <ThemedText type="small" themeColor="textSecondary">
          Group with next brackets two blocks into one superset. Ungroup splits them again.
        </ThemedText>
      </TourTarget>
    </View>
  );
}

function BoardRowView({
  params,
  kind,
  name,
  canBracket,
  onPerform,
  onKind,
  onBracket,
  onUngroup,
}: {
  params: RenderItemParams<BoardRow>;
  kind: "straight" | "superset" | "dropset";
  name: string;
  canBracket: boolean;
  onPerform: (blockId: string) => void;
  onKind: (blockId: string, kind: "straight" | "dropset") => void;
  onBracket: (blockId: string) => void;
  onUngroup: (blockId: string) => void;
}) {
  const theme = useTheme();
  const { item, drag, isActive } = params;
  if (item.type === "block") {
    const label = kind === "superset" ? "Superset" : kind === "dropset" ? "Drop-set" : "Straight set";
    return (
      <ScaleDecorator>
        <View
          style={[
            styles.blockHeader,
            {
              backgroundColor: isActive ? theme.backgroundSelected : theme.surface,
              borderWidth: 1,
              borderColor: theme.border,
            },
          ]}
        >
          <ThemedText type="smallBold">{label}</ThemedText>
          <View style={styles.actions}>
            <TextButton label="Perform" onPress={() => onPerform(item.blockId)} />
            {kind === "superset" ? (
              <TextButton label="Ungroup" onPress={() => onUngroup(item.blockId)} />
            ) : (
              <TextButton
                label={kind === "dropset" ? "Straight set" : "Drop-set"}
                onPress={() => onKind(item.blockId, kind === "dropset" ? "straight" : "dropset")}
              />
            )}
            {canBracket ? <TextButton label="Group with next" onPress={() => onBracket(item.blockId)} /> : null}
          </View>
        </View>
      </ScaleDecorator>
    );
  }

  return (
    <ScaleDecorator>
      <Pressable
        onLongPress={drag}
        accessibilityRole="button"
        accessibilityLabel={`Drag ${name}`}
        style={[styles.exercise, { backgroundColor: isActive ? theme.backgroundSelected : theme.background }]}
      >
        <ThemedText type="small">{name}</ThemedText>
      </Pressable>
    </ScaleDecorator>
  );
}

export function SetBlockPerform({
  onLogged,
}: {
  onLogged: (sets: LoggedSet[], latest?: LoggedSet) => void;
}) {
  const theme = useTheme();
  const session = useSetBlocks((state) => state.session);
  const stop = useSetBlocks((state) => state.stop);
  const setActiveDraft = useSetBlocks((state) => state.setActiveDraft);
  const setField = useSetBlocks((state) => state.setField);
  const commit = useSetBlocks((state) => state.commit);
  const finishDrop = useSetBlocks((state) => state.finishDrop);
  const startRest = useSetBlocks((state) => state.startRest);
  const skipRest = useSetBlocks((state) => state.skipRest);
  const tickRest = useSetBlocks((state) => state.tickRest);
  const [saveError, setSaveError] = useState<string | null>(null);
  const view = performView(session);
  const active = view?.exercises.find((item) => item.active) ?? view?.exercises[session.exerciseIndex];

  useEffect(() => {
    if (!session.rest.running) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      const delay = restTickDelay(useSetBlocks.getState().session.rest.endsAt, Date.now());
      timer = setTimeout(() => {
        tickRest();
        if (useSetBlocks.getState().session.rest.running) schedule();
      }, delay);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [session.rest.running, tickRest]);

  if (!view || !active) return null;

  async function logSet() {
    const result = commit();
    if (!result.saved || !result.exercise || result.exercise.exerciseId === 0) return;
    lightImpact();
    try {
      const saved = await saveWorkoutSet({
        exerciseId: result.exercise.exerciseId,
        exerciseName: result.exercise.name,
        weightKg: result.saved.weightKg,
        reps: result.saved.reps,
        setKind: result.saved.setKind,
      });
      onLogged(await loadTodayWorkout(), saved.set);
      setSaveError(null);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save that set.");
    }
  }

  return (
    <View style={styles.perform}>
      <View style={styles.performHeader}>
        <ThemedText type="smallBold">{view.prompt}</ThemedText>
        <TextButton
          label="Done"
          onPress={() => {
            stop();
            void cancelRestNotification();
          }}
        />
      </View>
      {view.exercises.map((item) => (
        <View
          key={item.exercise.id}
          accessibilityState={{ selected: item.active }}
          style={[
            styles.card,
            {
              borderColor: item.active ? theme.text : "transparent",
              backgroundColor: theme.background,
              opacity: item.active ? 1 : 0.45,
            },
          ]}
        >
          <ThemedText type="smallBold" compact>
            Exercise {item.letter} · {item.exercise.name}
          </ThemedText>
          <View style={styles.measures}>
            <Measure value={item.draft.weight || "—"} unit="kg" size="md" compact />
            <Measure value={item.draft.reps || "—"} unit="reps" size="md" compact />
          </View>
          {item.logged ? (
            <View style={styles.measures}>
              <Typography variant="label" themeColor="textSecondary" compact>
                Logged
              </Typography>
              <Measure value={item.logged.weightKg} unit="kg" size="sm" compact />
              <Measure value={item.logged.reps} unit="reps" size="sm" compact />
            </View>
          ) : null}
        </View>
      ))}
      <View style={styles.actions}>
        {view.canFinishDrop ? (
          <TextButton
            label="Finish drop-set"
            onPress={() => {
              lightImpact();
              finishDrop();
            }}
          />
        ) : null}
        <TourTarget id="rest-timer" style={styles.restTarget}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !view.canStartRest }}
            disabled={!view.canStartRest}
            onPress={() => {
              startRest();
              const rest = useSetBlocks.getState().session.rest;
              if (rest.running) void scheduleRestNotification(rest.secondsRemaining);
            }}
            style={[styles.rest, { opacity: view.canStartRest ? 1 : 0.4, borderColor: theme.text }]}
          >
            {session.rest.running ? (
              <Measure value={formatRest(session.rest.secondsRemaining)} unit="rest" size="md" compact />
            ) : (
              <ThemedText type="small" compact>
                Start rest
              </ThemedText>
            )}
          </Pressable>
        </TourTarget>
        {session.rest.ready || session.rest.running ? (
          <TextButton
            label="Skip rest"
            onPress={() => {
              skipRest();
              void cancelRestNotification();
            }}
          />
        ) : null}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {view.restReason}
      </ThemedText>
      {saveError ? (
        <ThemedText type="small" themeColor="textSecondary">
          {saveError}
        </ThemedText>
      ) : null}
      <Numpad
        field={session.field}
        weight={active.draft.weight}
        reps={active.draft.reps}
        canAdd={view.canCommit}
        onChangeField={setField}
        onChangeWeight={(weight) => setActiveDraft({ weight })}
        onChangeReps={(reps) => setActiveDraft({ reps })}
        onAddSet={() => void logSet()}
      />
    </View>
  );
}

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <ThemedText type="small">{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  list: {
    flex: 1,
  },
  blockHeader: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
    marginBottom: Spacing.one,
  },
  exercise: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    marginBottom: Spacing.one,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.three,
    alignItems: "center",
  },
  perform: {
    gap: Spacing.two,
  },
  performHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.two,
  },
  card: {
    borderWidth: 2,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.one,
  },
  measures: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: Spacing.three,
  },
  tourTarget: {
    borderRadius: Spacing.three,
  },
  restTarget: {
    borderRadius: Spacing.three,
  },
  rest: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
