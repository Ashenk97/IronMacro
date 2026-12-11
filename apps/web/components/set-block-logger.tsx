"use client";

import {
  DragDropContext,
  Draggable,
  Droppable,
  type DropResult,
} from "@hello-pangea/dnd";
import { EmptyStateCard } from "@/components/empty-state";
import { InvisibleInput } from "@/components/invisible-input";
import { MasterSearch } from "@/components/master-search";
import { Measure } from "@/components/measure";
import { PrBadge } from "@/components/pr-badge";
import { PrToast } from "@/components/pr-toast";
import { PressScale } from "@/components/press-scale";
import { TelemetryCard } from "@/components/telemetry-card";
import {
  detectPersonalRecords,
  formatRest,
  NEW_BLOCK_ID,
  performView,
  restTickDelay,
  useSetBlocks,
  type PerformExercise,
  type SetBlockSession,
  type TelemetryCardSet,
} from "@ironmacro/db";
import { useCallback, useEffect, useState } from "react";

import { exerciseResultLabel, searchExercises, type ExerciseChoice } from "@/lib/exercise-search";
import { persistWorkoutSet } from "@/lib/workout-persist";

export function SetBlockLogger() {
  const session = useSetBlocks((state) => state.session);
  const addExercise = useSetBlocks((state) => state.addExercise);
  const perform = useSetBlocks((state) => state.perform);
  const stop = useSetBlocks((state) => state.stop);
  const setKind = useSetBlocks((state) => state.setKind);
  const bracketWithNext = useSetBlocks((state) => state.bracketWithNext);
  const ungroup = useSetBlocks((state) => state.ungroup);
  const moveExercise = useSetBlocks((state) => state.moveExercise);
  const setActiveDraft = useSetBlocks((state) => state.setActiveDraft);
  const commit = useSetBlocks((state) => state.commit);
  const finishDrop = useSetBlocks((state) => state.finishDrop);
  const startRest = useSetBlocks((state) => state.startRest);
  const skipRest = useSetBlocks((state) => state.skipRest);
  const tickRest = useSetBlocks((state) => state.tickRest);
  const [name, setName] = useState("");
  const [prBadges, setPrBadges] = useState<Record<string, string>>({});
  const [sessionBadges, setSessionBadges] = useState<string[]>([]);
  const [prToast, setPrToast] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const hideToast = useCallback(() => setPrToast(null), []);
  const view = performView(session);

  function addCatalogExercise(exercise: ExerciseChoice) {
    addExercise({ exerciseId: exercise.id, name: exercise.name });
    setName("");
  }

  function logSet() {
    const prior = useSetBlocks.getState().session;
    const priorView = performView(prior);
    const active =
      priorView?.exercises.find((item) => item.active) ??
      priorView?.exercises[prior.exerciseIndex] ??
      null;
    const history = active ? exerciseHistory(prior, active.exercise.exerciseId) : [];
    const result = commit();
    if (!result.saved || !result.exercise) return;
    const pr = detectPersonalRecords(result.saved, history);
    if (pr.badge) {
      setPrBadges((current) => ({ ...current, [result.exercise!.id]: pr.badge! }));
      rememberSessionBadge(pr.badge);
      setPrToast(pr.badge);
    }
    void persistWorkoutSet({
      exerciseId: result.exercise.exerciseId,
      exerciseName: result.exercise.name,
      weightKg: result.saved.weightKg,
      reps: result.saved.reps,
      setKind: result.saved.setKind === "dropset" ? "dropset" : "working",
    }).then((synced) => {
      setSyncNotice(synced.notice);
      if (synced.badge && !pr.badge) {
        setPrBadges((current) => ({ ...current, [result.exercise!.id]: synced.badge! }));
        rememberSessionBadge(synced.badge);
        setPrToast(synced.badge);
      }
    });
  }

  useEffect(() => {
    if (!session.rest.running) return;
    let timer = 0;
    const schedule = () => {
      const delay = restTickDelay(useSetBlocks.getState().session.rest.endsAt, Date.now());
      timer = window.setTimeout(() => {
        tickRest();
        if (useSetBlocks.getState().session.rest.running) schedule();
      }, delay);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [session.rest.running, tickRest]);

  function onDragEnd(result: DropResult) {
    const destination = result.destination;
    if (!destination) return;
    moveExercise(result.source.droppableId, result.source.index, destination.droppableId, destination.index);
  }

  const loggedSets = sessionTelemetrySets(session);

  function rememberSessionBadge(badge: string) {
    setSessionBadges((current) => (current.includes(badge) ? current : [...current, badge]));
  }

  return (
    <div className="flex flex-col gap-6">
      <TelemetryCard sets={loggedSets} badges={sessionBadges} />
      <div id="superset-exercises">
        <MasterSearch
          label="Exercise"
          placeholder="Search the exercise catalog"
          value={name}
          onValueChange={setName}
          search={searchExercises}
          itemLabel={exerciseResultLabel}
          onSelect={addCatalogExercise}
          variant="line"
        />
      </div>
      {syncNotice ? <p className="text-sm text-muted-foreground">{syncNotice}</p> : null}

      <DragDropContext onDragEnd={onDragEnd}>
        <div id="superset-blocks" className="flex flex-col gap-4">
          {session.blocks.length === 0 ? (
            <EmptyStateCard
              scene="empty-workout"
              headline="No sets logged"
              description="Pick an exercise from the catalog to open a set block. Drag exercises together later to bracket a superset."
              actionLabel="+ Search exercises above"
              entryLabel="Exercise"
              entryPlaceholder="Barbell squat"
              onSubmit={(value) => {
                addExercise({ exerciseId: 0, name: value });
                setName("");
              }}
            />
          ) : null}
          {session.blocks.map((block, blockIndex) => (
            <section key={block.id} className="rounded-xl border border-border p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold">
                  {block.kind === "superset" ? "Superset" : block.kind === "dropset" ? "Drop-set" : "Straight set"}
                </h2>
                <button type="button" className="rounded-full border border-border px-3 py-1 text-sm" onClick={() => perform(block.id)}>
                  Perform
                </button>
                {block.exercises.length === 1 ? (
                  <button
                    type="button"
                    className="rounded-full border border-border px-3 py-1 text-sm"
                    onClick={() => setKind(block.id, block.kind === "dropset" ? "straight" : "dropset")}
                  >
                    {block.kind === "dropset" ? "Straight set" : "Make drop-set"}
                  </button>
                ) : (
                  <button type="button" className="rounded-full border border-border px-3 py-1 text-sm" onClick={() => ungroup(block.id)}>
                    Ungroup
                  </button>
                )}
                {blockIndex < session.blocks.length - 1 ? (
                  <button
                    type="button"
                    className="rounded-full border border-border px-3 py-1 text-sm"
                    onClick={() => bracketWithNext(block.id)}
                  >
                    Group with next
                  </button>
                ) : null}
              </div>
              <Droppable droppableId={block.id} type="exercise">
                {(provided) => (
                  <div ref={provided.innerRef} {...provided.droppableProps} className="flex flex-col gap-2">
                    {block.exercises.map((exercise, index) => (
                      <Draggable key={exercise.id} draggableId={exercise.id} index={index}>
                        {(dragProvided, snapshot) => (
                          <div
                            ref={dragProvided.innerRef}
                            {...dragProvided.draggableProps}
                            className={`rounded-lg border border-border px-3 py-2 text-sm ${snapshot.isDragging ? "bg-muted" : "bg-background"}`}
                          >
                            <PressScale>
                            <span {...dragProvided.dragHandleProps} className="mr-2 cursor-grab" aria-label={`Drag ${exercise.name}`}>
                              ::
                            </span>
                            {exercise.name}
                            </PressScale>
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
              {block.rounds.length > 0 ? (
                <ul className="mt-3 flex flex-col gap-1 text-sm text-muted-foreground">
                  {block.rounds.map((round, roundIndex) => (
                    <li key={`${block.id}-${roundIndex}`}>
                      <PressScale>
                      <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="text-unit text-muted-foreground">Round {roundIndex + 1}</span>
                        {round.entries.map((entry, entryIndex) => (
                          <span key={`${block.id}-${roundIndex}-${entryIndex}`} className="inline-flex items-baseline gap-1.5">
                            <span className="text-figure-sm">{entry.weightKg}</span>
                            <span className="text-unit text-muted-foreground">kg</span>
                            <span className="text-unit text-muted-foreground">×</span>
                            <span className="text-figure-sm">{entry.reps}</span>
                            <span className="text-unit text-muted-foreground">reps</span>
                          </span>
                        ))}
                      </span>
                      </PressScale>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
          <Droppable droppableId={NEW_BLOCK_ID} type="exercise">
            {(provided) => (
              <div
                ref={provided.innerRef}
                {...provided.droppableProps}
                className="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground"
              >
                Drop an exercise here to start a new set block.
                {provided.placeholder}
              </div>
            )}
          </Droppable>
        </div>
      </DragDropContext>

      {view ? (
        <section className="rounded-xl border border-border p-4">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-section-title">Logging</h2>
              <p className="text-sm text-muted-foreground">{view.prompt}</p>
            </div>
            <button type="button" className="text-sm underline-offset-4 hover:underline" onClick={stop}>
              Done
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {view.exercises.map((item) => (
              <ExerciseFields
                key={item.exercise.id}
                item={item}
                prBadge={prBadges[item.exercise.id] ?? null}
                onDraft={setActiveDraft}
              />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <PressScale className="w-fit">
            <button
              type="button"
              disabled={!view.canCommit}
              onClick={logSet}
              className="rounded-lg bg-foreground px-4 py-2 text-sm text-background disabled:opacity-40"
            >
              {view.block.kind === "dropset" ? "Log drop" : view.block.kind === "superset" ? "Log exercise" : "Log set"}
            </button>
            </PressScale>
            {view.canFinishDrop ? (
              <button type="button" onClick={finishDrop} className="rounded-lg border border-border px-4 py-2 text-sm">
                Finish drop-set
              </button>
            ) : null}
            <button
              type="button"
              disabled={!view.canStartRest}
              onClick={startRest}
              className="rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-40"
            >
              {session.rest.running ? (
                <Measure value={formatRest(session.rest.secondsRemaining)} unit="rest" size="sm" />
              ) : (
                "Start rest"
              )}
            </button>
            {session.rest.ready || session.rest.running ? (
              <button type="button" onClick={skipRest} className="rounded-lg border border-border px-4 py-2 text-sm">
                Skip rest
              </button>
            ) : null}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{view.restReason}</p>
        </section>
      ) : null}
      <PrToast message={prToast} onHide={hideToast} />
    </div>
  );
}

function ExerciseFields({
  item,
  prBadge,
  onDraft,
}: {
  item: PerformExercise;
  prBadge: string | null;
  onDraft: (patch: { weight?: string; reps?: string }) => void;
}) {
  return (
    <fieldset
      aria-current={item.active ? "true" : undefined}
      disabled={!item.active}
      className={`rounded-xl border p-3 ${item.active ? "border-foreground bg-background" : "border-border bg-background opacity-45"}`}
    >
      <legend className="px-1 text-sm font-medium">
        Exercise {item.letter} · {item.exercise.name}
      </legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <InvisibleInput
          label="Weight kg"
          aria-label={`${item.exercise.name} weight`}
          inputMode="decimal"
          value={item.draft.weight}
          onChange={(event) => onDraft({ weight: event.target.value })}
        />
        <InvisibleInput
          label="Reps"
          aria-label={`${item.exercise.name} reps`}
          inputMode="numeric"
          value={item.draft.reps}
          onChange={(event) => onDraft({ reps: event.target.value })}
        />
      </div>
      {item.logged ? (
        <p className="mt-2 inline-flex flex-wrap items-baseline gap-1.5" data-numeric>
          <span className="text-figure-sm">{item.logged.weightKg}</span>
          <span className="text-unit text-muted-foreground">kg</span>
          <span className="text-unit text-muted-foreground">×</span>
          <span className="text-figure-sm">{item.logged.reps}</span>
          <span className="text-unit text-muted-foreground">reps</span>
          {prBadge ? <PrBadge label={prBadge} className="ml-1" /> : null}
        </p>
      ) : (
        <p className="mt-2 text-unit text-muted-foreground">Not logged this round</p>
      )}
    </fieldset>
  );
}

function sessionTelemetrySets(session: SetBlockSession): TelemetryCardSet[] {
  const sets: TelemetryCardSet[] = [];
  for (const block of session.blocks) {
    const entries = [
      ...block.rounds.flatMap((round) => round.entries),
      ...(block.openRound?.entries ?? []),
      ...(block.openRound?.drops ?? []),
    ];
    for (const entry of entries) {
      const exercise = block.exercises.find((item) => item.id === entry.exerciseKey);
      sets.push({
        exerciseId: exercise?.exerciseId,
        exerciseName: exercise?.name,
        weightKg: entry.weightKg,
        reps: entry.reps,
        setKind: entry.setKind,
      });
    }
  }
  return sets;
}

function exerciseHistory(session: SetBlockSession, exerciseId: number) {
  const samples: { weightKg: number; reps: number }[] = [];
  for (const block of session.blocks) {
    const keys = new Set(
      block.exercises.filter((exercise) => exercise.exerciseId === exerciseId).map((exercise) => exercise.id),
    );
    for (const round of block.rounds) {
      for (const entry of round.entries) {
        if (keys.has(entry.exerciseKey)) samples.push({ weightKg: entry.weightKg, reps: entry.reps });
      }
    }
    for (const entry of block.openRound?.entries ?? []) {
      if (keys.has(entry.exerciseKey)) samples.push({ weightKg: entry.weightKg, reps: entry.reps });
    }
    for (const entry of block.openRound?.drops ?? []) {
      if (keys.has(entry.exerciseKey)) samples.push({ weightKg: entry.weightKg, reps: entry.reps });
    }
  }
  return samples;
}
