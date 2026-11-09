import { create } from "zustand";

import {
  addExercise,
  applyBoardOrder,
  bracketWithNext,
  commitActiveSet,
  emptySession,
  finishDrop,
  moveExercise,
  performBlock,
  setActiveField,
  setBlockKind,
  setDraft,
  skipRest,
  startRest,
  stopPerforming,
  syncRest,
  ungroupBlock,
  type BlockKind,
  type BoardRow,
  type CatalogExerciseRef,
  type CommitResult,
  type SetBlockSession,
  type SetDraft,
  type SetField,
} from "./set-blocks.ts";

interface SetBlockStore {
  session: SetBlockSession;
  addExercise: (exercise: CatalogExerciseRef) => void;
  perform: (blockId: string) => void;
  stop: () => void;
  setKind: (blockId: string, kind: BlockKind) => void;
  bracketWithNext: (blockId: string) => void;
  ungroup: (blockId: string) => void;
  moveExercise: (fromBlockId: string, fromIndex: number, toBlockId: string, toIndex: number) => void;
  applyBoardOrder: (rows: readonly BoardRow[]) => void;
  setActiveDraft: (patch: Partial<SetDraft>) => void;
  setField: (field: SetField) => void;
  commit: () => CommitResult;
  finishDrop: () => void;
  startRest: () => void;
  skipRest: () => void;
  tickRest: () => void;
  reset: () => void;
  resume: (session: SetBlockSession) => void;
}

let sequence = 0;

function nextId(prefix: string): string {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

export const useSetBlocks = create<SetBlockStore>((set, get) => ({
  session: emptySession(),

  addExercise(exercise) {
    set({
      session: addExercise(get().session, exercise, { blockId: nextId("block"), exerciseId: nextId("exercise") }),
    });
  },

  perform(blockId) {
    set({ session: performBlock(get().session, blockId) });
  },

  stop() {
    set({ session: stopPerforming(get().session) });
  },

  setKind(blockId, kind) {
    set({ session: setBlockKind(get().session, blockId, kind) });
  },

  bracketWithNext(blockId) {
    set({ session: bracketWithNext(get().session, blockId) });
  },

  ungroup(blockId) {
    set({ session: ungroupBlock(get().session, blockId) });
  },

  moveExercise(fromBlockId, fromIndex, toBlockId, toIndex) {
    set({
      session: moveExercise(get().session, fromBlockId, fromIndex, toBlockId, toIndex, nextId("block")),
    });
  },

  applyBoardOrder(rows) {
    set({ session: applyBoardOrder(get().session, rows) });
  },

  setActiveDraft(patch) {
    const session = get().session;
    const block = session.blocks.find((item) => item.id === session.performingBlockId);
    const exercise = block?.exercises[session.exerciseIndex];
    if (!exercise) return;
    set({ session: setDraft(session, exercise.id, patch) });
  },

  setField(field) {
    set({ session: setActiveField(get().session, field) });
  },

  commit() {
    const result = commitActiveSet(get().session);
    set({ session: result.session });
    return result;
  },

  finishDrop() {
    set({ session: finishDrop(get().session) });
  },

  startRest() {
    set({ session: startRest(get().session) });
  },

  skipRest() {
    set({ session: skipRest(get().session) });
  },

  tickRest() {
    const session = get().session;
    const next = syncRest(session, Date.now());
    if (next !== session) set({ session: next });
  },

  reset() {
    set({ session: emptySession() });
  },

  resume(session) {
    sequence = Math.max(sequence, highestWorkoutId(session));
    set({ session });
  },
}));

function highestWorkoutId(session: SetBlockSession): number {
  let max = 0;
  const visit = (id: string) => {
    const match = /(\d+)$/.exec(id);
    if (match) max = Math.max(max, Number(match[1]));
  };
  for (const block of session.blocks) {
    visit(block.id);
    for (const exercise of block.exercises) visit(exercise.id);
  }
  return max;
}
