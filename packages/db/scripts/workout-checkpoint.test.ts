import assert from "node:assert/strict";
import test from "node:test";

import { emptySession, REST_SECONDS, type SetBlockSession } from "../src/set-blocks.ts";
import { useSetBlocks } from "../src/set-block-store.ts";
import {
  createWorkoutCheckpointController,
  parseCheckpoint,
  rehydrateSession,
  resumeWorkoutMessage,
  sessionIsActive,
  type WorkoutCheckpoint,
  type WorkoutStateStorage,
} from "../src/workout-checkpoint.ts";

function memory(initial: string | null = null): WorkoutStateStorage & { snapshot(): string | null } {
  let value = initial;
  return {
    snapshot: () => value,
    async read() {
      return value;
    },
    async write(next) {
      value = next;
    },
    async remove() {
      value = null;
    },
  };
}

function checkpoint(session: SetBlockSession, savedAt: number): WorkoutCheckpoint {
  return { version: 1, savedAt, session };
}

test("an empty board is idle and a logged block is an active session", () => {
  assert.equal(sessionIsActive(emptySession()), false);
  const session = emptySession();
  session.blocks.push({
    id: "block-1",
    kind: "straight",
    restSeconds: REST_SECONDS,
    exercises: [{ id: "exercise-1", exerciseId: 4, name: "Bench Press" }],
    rounds: [{ entries: [{ exerciseKey: "exercise-1", weightKg: 100, reps: 8, setKind: "working" }] }],
    openRound: null,
  });
  assert.equal(sessionIsActive(session), true);
});

test("rehydrates a running rest timer to the original millisecond deadline", () => {
  const saved = checkpoint(
    {
      ...emptySession(),
      performingBlockId: "block-1",
      blocks: [
        {
          id: "block-1",
          kind: "straight",
          restSeconds: 90,
          exercises: [{ id: "exercise-1", exerciseId: 4, name: "Bench Press" }],
          rounds: [{ entries: [{ exerciseKey: "exercise-1", weightKg: 100, reps: 8, setKind: "working" }] }],
          openRound: null,
        },
      ],
      rest: { running: true, ready: false, secondsRemaining: 90, endsAt: 90_000 },
    },
    0,
  );

  const resumed = rehydrateSession(saved, 5_400);
  assert.equal(resumed.rest.endsAt, 90_000);
  assert.equal(resumed.rest.secondsRemaining, 85);
  assert.equal(90_000 - 5_400, 84_600);
  assert.equal(resumeWorkoutMessage(saved, 5_400), "Bench Press is still in progress. 1 set is logged. Rest has 1:25 left.");

  const finished = rehydrateSession(saved, 90_000);
  assert.equal(finished.rest.running, false);
  assert.equal(finished.rest.secondsRemaining, 0);
  assert.equal(finished.blocks[0]?.rounds.length, 1);
});

test("a checkpoint without a deadline uses the save time and the remaining seconds", () => {
  const saved = checkpoint(
    {
      ...emptySession(),
      rest: { running: true, ready: false, secondsRemaining: 10 },
    },
    1_000,
  );
  const resumed = rehydrateSession(saved, 4_600);
  assert.equal(resumed.rest.endsAt, 11_000);
  assert.equal(resumed.rest.secondsRemaining, 7);
});

test("corrupt storage is ignored", () => {
  assert.equal(parseCheckpoint(null), null);
  assert.equal(parseCheckpoint("{"), null);
  assert.equal(parseCheckpoint(JSON.stringify({ version: 2, savedAt: 1, session: emptySession() })), null);
});

test("every session change is written, and a fresh launch offers the orphaned workout", async () => {
  useSetBlocks.getState().reset();
  let now = 50_000;
  const storage = memory();
  const first = createWorkoutCheckpointController(storage, () => now);
  await first.init();
  useSetBlocks.getState().addExercise({ exerciseId: 4, name: "Bench Press" });
  useSetBlocks.getState().setActiveDraft({ weight: "100", reps: "5" });
  const raw = storage.snapshot();
  assert.ok(raw);
  const saved = parseCheckpoint(raw);
  assert.equal(saved?.savedAt, 50_000);
  assert.equal(saved?.session.blocks[0]?.exercises[0]?.name, "Bench Press");
  assert.equal(saved?.session.drafts[saved.session.blocks[0]?.exercises[0]?.id ?? ""]?.weight, "100");
  first.destroy();

  useSetBlocks.getState().reset();
  const second = createWorkoutCheckpointController(storage, () => now);
  await second.init();
  assert.match(resumeWorkoutMessage(second.getOffer()!, now), /Bench Press is still in progress/);
  assert.equal(storage.snapshot(), raw);

  now = 52_500;
  second.resume();
  const restored = useSetBlocks.getState().session;
  assert.equal(restored.blocks[0]?.exercises[0]?.name, "Bench Press");
  assert.equal(restored.performingBlockId, restored.blocks[0]?.id);
  useSetBlocks.getState().addExercise({ exerciseId: 9, name: "Row" });
  const ids = useSetBlocks.getState().session.blocks.map((block) => block.id);
  assert.equal(new Set(ids).size, ids.length);
  second.destroy();
  useSetBlocks.getState().reset();
});

test("discard drops the orphaned session and later logging starts a new checkpoint", async () => {
  useSetBlocks.getState().reset();
  const storage = memory(
    JSON.stringify(
      checkpoint(
        {
          ...emptySession(),
          performingBlockId: "block-3",
          blocks: [
            {
              id: "block-3",
              kind: "straight",
              restSeconds: 90,
              exercises: [{ id: "exercise-3", exerciseId: 1, name: "Squat" }],
              rounds: [],
              openRound: null,
            },
          ],
        },
        10,
      ),
    ),
  );
  const controller = createWorkoutCheckpointController(storage, () => 10);
  await controller.init();
  assert.equal(controller.getOffer()?.session.blocks[0]?.exercises[0]?.name, "Squat");
  controller.discard();
  assert.equal(controller.getOffer(), null);
  assert.equal(storage.snapshot(), null);
  assert.equal(useSetBlocks.getState().session.blocks.length, 0);

  useSetBlocks.getState().addExercise({ exerciseId: 2, name: "Deadlift" });
  assert.match(storage.snapshot() ?? "", /Deadlift/);
  controller.destroy();
  useSetBlocks.getState().reset();
});
