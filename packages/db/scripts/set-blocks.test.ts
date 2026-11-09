import assert from "node:assert/strict";
import test from "node:test";

import { useSetBlocks } from "../src/set-block-store.ts";
import {
  addExercise,
  applyBoardOrder,
  boardRows,
  bracketWithNext,
  commitActiveSet,
  emptySession,
  finishDrop,
  moveExercise,
  performBlock,
  performView,
  setBlockKind,
  setDraft,
  startRest,
  tickRest,
  ungroupBlock,
  type BoardRow,
  type SetBlockSession,
} from "../src/set-blocks.ts";

function pair(): SetBlockSession {
  let session = emptySession();
  session = addExercise(session, { exerciseId: 1, name: "Bench Press" }, { blockId: "b1", exerciseId: "e1" });
  session = addExercise(session, { exerciseId: 2, name: "Barbell Row" }, { blockId: "b2", exerciseId: "e2" });
  return session;
}

test("bracketing two exercises builds one superset block", () => {
  const session = bracketWithNext(pair(), "b1");
  assert.equal(session.blocks.length, 1);
  assert.equal(session.blocks[0]?.kind, "superset");
  assert.deepEqual(
    session.blocks[0]?.exercises.map((exercise) => exercise.name),
    ["Bench Press", "Barbell Row"],
  );
});

test("a superset alternates the active exercise and holds rest until both sets are logged", () => {
  let session = performBlock(bracketWithNext(pair(), "b1"), "b1");
  session = setDraft(session, "e1", { weight: "100", reps: "8" });
  let committed = commitActiveSet(session);
  session = committed.session;

  assert.equal(committed.saved?.setKind, "working");
  assert.equal(session.exerciseIndex, 1);
  assert.equal(session.rest.ready, false);
  const midway = performView(session);
  assert.equal(midway?.exercises[0]?.active, false);
  assert.equal(midway?.exercises[1]?.active, true);
  assert.equal(midway?.canStartRest, false);
  assert.equal(midway?.canCommit, false);
  assert.equal(midway?.restReason, "Log Exercise B before rest.");
  assert.match(midway?.prompt ?? "", /Exercise B/);

  session = setDraft(session, "e2", { weight: "80", reps: "10" });
  committed = commitActiveSet(session);
  session = committed.session;
  const ready = performView(session);
  assert.equal(ready?.canStartRest, true);
  assert.equal(ready?.canCommit, false);
  assert.equal(session.blocks[0]?.openRound?.entries.length, 2);
  assert.equal(session.blocks[0]?.rounds.length, 0);

  session = startRest(session);
  assert.equal(session.rest.running, true);
  assert.equal(session.exerciseIndex, 0);
  assert.equal(session.blocks[0]?.rounds.length, 1);
  assert.equal(session.blocks[0]?.rounds[0]?.entries[1]?.weightKg, 80);
  assert.equal(performView(session)?.canCommit, false);

  session = tickRest({ ...session, rest: { ...session.rest, secondsRemaining: 1 } });
  assert.equal(session.rest.running, false);
  session = setDraft(session, "e1", { weight: "100", reps: "8" });
  assert.equal(performView(session)?.exercises[0]?.active, true);
  assert.equal(commitActiveSet(session).session.exerciseIndex, 1);
});

test("a drop-set keeps rest locked until the drops are finished", () => {
  let session = setBlockKind(pair(), "b1", "dropset");
  session = performBlock(session, "b1");
  session = setDraft(session, "e1", { weight: "100", reps: "8" });
  session = commitActiveSet(session).session;
  session = setDraft(session, "e1", { weight: "70", reps: "6" });
  const second = commitActiveSet(session);
  session = second.session;

  assert.equal(second.saved?.setKind, "dropset");
  assert.equal(performView(session)?.canStartRest, false);
  assert.equal(performView(session)?.restReason, "Finish the drop-set before rest.");
  assert.equal(performView(session)?.canFinishDrop, true);
  session = finishDrop(session);
  assert.equal(performView(session)?.canStartRest, true);
  session = startRest(session);
  assert.deepEqual(
    session.blocks.find((block) => block.id === "b1")?.rounds[0]?.entries.map((entry) => entry.weightKg),
    [100, 70],
  );
});

test("ungrouping a finished superset keeps each exercise's logged sets", () => {
  let session = performBlock(bracketWithNext(pair(), "b1"), "b1");
  session = setDraft(session, "e1", { weight: "100", reps: "8" });
  session = commitActiveSet(session).session;
  session = setDraft(session, "e2", { weight: "80", reps: "10" });
  session = commitActiveSet(session).session;
  session = startRest(session);
  session = ungroupBlock(session, "b1");
  assert.equal(session.blocks.length, 2);
  assert.equal(session.blocks[0]?.rounds[0]?.entries[0]?.weightKg, 100);
  assert.equal(session.blocks[1]?.rounds[0]?.entries[0]?.weightKg, 80);
});

test("dragging an exercise into another block brackets them", () => {
  const moved = moveExercise(pair(), "b2", 0, "b1", 1, "b3");
  assert.equal(moved.blocks.length, 1);
  assert.equal(moved.blocks[0]?.kind, "superset");

  const rows: BoardRow[] = boardRows(pair());
  const bench = rows[1];
  const rowHeader = rows[2];
  const row = rows[3];
  assert.ok(bench && rowHeader && row);
  const reordered = applyBoardOrder(pair(), [rows[0]!, row, bench, rowHeader]);
  assert.equal(reordered.blocks.length, 1);
  assert.deepEqual(
    reordered.blocks[0]?.exercises.map((exercise) => exercise.name),
    ["Barbell Row", "Bench Press"],
  );
});

test("the zustand store keeps the nested superset round", () => {
  useSetBlocks.getState().reset();
  useSetBlocks.getState().addExercise({ exerciseId: 11, name: "Bench Press" });
  useSetBlocks.getState().addExercise({ exerciseId: 12, name: "Barbell Row" });
  const first = useSetBlocks.getState().session.blocks[0];
  assert.ok(first);
  useSetBlocks.getState().bracketWithNext(first.id);
  useSetBlocks.getState().perform(first.id);
  const exerciseA = useSetBlocks.getState().session.blocks[0]?.exercises[0];
  assert.ok(exerciseA);
  useSetBlocks.setState((state) => ({ session: setDraft(state.session, exerciseA.id, { weight: "60", reps: "12" }) }));
  const committed = useSetBlocks.getState().commit();
  const session = useSetBlocks.getState().session;
  assert.equal(committed.saved?.reps, 12);
  assert.equal(session.exerciseIndex, 1);
  assert.equal(session.blocks[0]?.openRound?.entries.length, 1);
  assert.equal(session.rest.ready, false);
});
