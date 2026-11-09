"use client";

import {
  DragDropContext,
  Draggable,
  Droppable,
  type DropResult,
} from "@hello-pangea/dnd";
import { InvisibleInput } from "@/components/invisible-input";
import { PressScale } from "@/components/press-scale";
import {
  formatRest,
  NEW_BLOCK_ID,
  performView,
  restTickDelay,
  useSetBlocks,
  type PerformExercise,
} from "@ironmacro/db";
import { useEffect, useState } from "react";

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
  const view = performView(session);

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

  function addNamed() {
    const trimmed = name.trim();
    if (!trimmed) return;
    addExercise({ exerciseId: 0, name: trimmed });
    setName("");
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          addNamed();
        }}
      >
        <InvisibleInput
          label="Exercise"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="min-w-0 flex-1"
        />
        <button type="submit" className="rounded-lg border border-border px-4 py-2 text-sm sm:self-end">
          Add to a set block
        </button>
      </form>

      <DragDropContext onDragEnd={onDragEnd}>
        <div className="flex flex-col gap-4">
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
                      Round {roundIndex + 1}: {round.entries.map((entry) => `${entry.weightKg} kg × ${entry.reps}`).join(" · ")}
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
              <h2 className="text-lg font-semibold">Logging</h2>
              <p className="text-sm text-muted-foreground">{view.prompt}</p>
            </div>
            <button type="button" className="text-sm underline-offset-4 hover:underline" onClick={stop}>
              Done
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {view.exercises.map((item) => (
              <ExerciseFields key={item.exercise.id} item={item} onDraft={setActiveDraft} />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <PressScale className="w-fit">
            <button
              type="button"
              disabled={!view.canCommit}
              onClick={() => commit()}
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
              {session.rest.running ? `Rest ${formatRest(session.rest.secondsRemaining)}` : "Start rest"}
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
    </div>
  );
}

function ExerciseFields({
  item,
  onDraft,
}: {
  item: PerformExercise;
  onDraft: (patch: { weight?: string; reps?: string }) => void;
}) {
  const logged = item.logged ? `${item.logged.weightKg} kg × ${item.logged.reps}` : "Not logged this round";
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
      <p className="mt-2 text-xs text-muted-foreground">{logged}</p>
    </fieldset>
  );
}
