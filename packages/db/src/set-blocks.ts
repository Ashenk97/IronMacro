/** One bracket of exercises logged together before the rest timer can start. */

export const REST_SECONDS = 90;
export const NEW_BLOCK_ID = "new-block";

export type BlockKind = "straight" | "superset" | "dropset";
export type SetField = "weight" | "reps";
export type LoggedSetKind = "working" | "dropset";

export interface BlockExercise {
  id: string;
  exerciseId: number;
  name: string;
}

export interface RoundEntry {
  exerciseKey: string;
  weightKg: number;
  reps: number;
  setKind: LoggedSetKind;
}

export interface RoundLog {
  entries: RoundEntry[];
}

export interface OpenRound {
  entries: RoundEntry[];
  drops: RoundEntry[];
}

export interface SetBlock {
  id: string;
  kind: BlockKind;
  restSeconds: number;
  exercises: BlockExercise[];
  rounds: RoundLog[];
  openRound: OpenRound | null;
}

export interface RestState {
  running: boolean;
  secondsRemaining: number;
  ready: boolean;
  /** Epoch milliseconds when a running timer reaches zero. */
  endsAt?: number | null;
}

export interface SetDraft {
  weight: string;
  reps: string;
}

export interface SetBlockSession {
  blocks: SetBlock[];
  performingBlockId: string | null;
  exerciseIndex: number;
  field: SetField;
  drafts: Record<string, SetDraft>;
  rest: RestState;
}

export interface CatalogExerciseRef {
  exerciseId: number;
  name: string;
}

export interface BoardRow {
  key: string;
  type: "block" | "exercise";
  blockId: string;
  exerciseKey: string | null;
}

export interface PerformExercise {
  exercise: BlockExercise;
  letter: string;
  active: boolean;
  logged: RoundEntry | null;
  draft: SetDraft;
}

export interface PerformView {
  block: SetBlock;
  roundNumber: number;
  exercises: PerformExercise[];
  prompt: string;
  canCommit: boolean;
  canStartRest: boolean;
  canFinishDrop: boolean;
  restReason: string;
}

export interface CommitResult {
  session: SetBlockSession;
  saved: RoundEntry | null;
  exercise: BlockExercise | null;
}

const idleRest = (): RestState => ({ running: false, secondsRemaining: 0, ready: false });

export function emptySession(): SetBlockSession {
  return {
    blocks: [],
    performingBlockId: null,
    exerciseIndex: 0,
    field: "weight",
    drafts: {},
    rest: idleRest(),
  };
}

export function exerciseLetter(index: number): string {
  return index >= 0 && index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
}

export function formatRest(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const remain = safe % 60;
  return `${minutes}:${String(remain).padStart(2, "0")}`;
}

export function addExercise(
  session: SetBlockSession,
  exercise: CatalogExerciseRef,
  ids: { blockId: string; exerciseId: string },
): SetBlockSession {
  const name = exercise.name.trim();
  if (!name || !Number.isInteger(exercise.exerciseId) || exercise.exerciseId < 0) return session;
  const block: SetBlock = {
    id: ids.blockId,
    kind: "straight",
    restSeconds: REST_SECONDS,
    exercises: [{ id: ids.exerciseId, exerciseId: exercise.exerciseId, name }],
    rounds: [],
    openRound: null,
  };
  const next: SetBlockSession = {
    ...session,
    blocks: [...session.blocks, block],
    drafts: { ...session.drafts, [ids.exerciseId]: { weight: "", reps: "8" } },
  };
  if (session.performingBlockId) return next;
  return performBlock(next, ids.blockId);
}

export function performBlock(session: SetBlockSession, blockId: string): SetBlockSession {
  if (!session.blocks.some((block) => block.id === blockId)) return session;
  if (session.performingBlockId === blockId) return session;
  return {
    ...session,
    performingBlockId: blockId,
    exerciseIndex: 0,
    field: "weight",
    rest: idleRest(),
  };
}

export function stopPerforming(session: SetBlockSession): SetBlockSession {
  return { ...session, performingBlockId: null, exerciseIndex: 0, field: "weight", rest: idleRest() };
}

export function setBlockKind(session: SetBlockSession, blockId: string, kind: BlockKind): SetBlockSession {
  const block = session.blocks.find((item) => item.id === blockId);
  if (!block) return session;
  if (kind === "dropset" && block.exercises.length !== 1) return session;
  if (kind === "superset" && block.exercises.length < 2) return session;
  if (kind === "straight" && block.exercises.length !== 1) return session;
  if (block.kind === kind) return session;
  const nextBlock: SetBlock = { ...block, kind, openRound: null };
  return reconcile({ ...replaceBlock(session, nextBlock), rest: session.performingBlockId === blockId ? idleRest() : session.rest }, session);
}

export function bracketWithNext(session: SetBlockSession, blockId: string): SetBlockSession {
  const index = session.blocks.findIndex((block) => block.id === blockId);
  const block = session.blocks[index];
  const next = session.blocks[index + 1];
  if (!block || !next) return session;
  const exercises = [...block.exercises];
  for (const exercise of next.exercises) {
    if (!exercises.some((item) => item.id === exercise.id)) exercises.push(exercise);
  }
  const merged: SetBlock = {
    ...block,
    kind: exercises.length >= 2 ? "superset" : "straight",
    exercises,
    openRound: null,
  };
  const blocks = session.blocks.filter((item) => item.id !== next.id).map((item) => (item.id === block.id ? merged : item));
  return reconcile({ ...session, blocks }, session);
}

export function ungroupBlock(session: SetBlockSession, blockId: string): SetBlockSession {
  const block = session.blocks.find((item) => item.id === blockId);
  if (!block || block.exercises.length < 2) return session;
  const index = session.blocks.findIndex((item) => item.id === blockId);
  const split = block.exercises.map((exercise, exerciseIndex) => ({
    id: exerciseIndex === 0 ? block.id : `${block.id}:${exercise.id}`,
    kind: "straight" as const,
    restSeconds: block.restSeconds,
    exercises: [exercise],
    rounds: roundsForExercise(block, exercise.id),
    openRound: null,
  }));
  const blocks = [...session.blocks.slice(0, index), ...split, ...session.blocks.slice(index + 1)];
  return reconcile({ ...session, blocks }, session);
}

export function moveExercise(
  session: SetBlockSession,
  fromBlockId: string,
  fromIndex: number,
  toBlockId: string,
  toIndex: number,
  newBlockId: string,
): SetBlockSession {
  const source = session.blocks.find((block) => block.id === fromBlockId);
  const exercise = source?.exercises[fromIndex];
  if (!source || !exercise) return session;
  if (fromBlockId === toBlockId && fromIndex === toIndex) return session;

  const sourceExercises = source.exercises.filter((item) => item.id !== exercise.id);
  let blocks = session.blocks.map((block) => (block.id === source.id ? { ...block, exercises: sourceExercises } : block));

  if (toBlockId === NEW_BLOCK_ID) {
    blocks = [
      ...blocks,
      {
        id: newBlockId,
        kind: "straight",
        restSeconds: REST_SECONDS,
        exercises: [exercise],
        rounds: [],
        openRound: null,
      },
    ];
  } else {
    const destination = blocks.find((block) => block.id === toBlockId);
    if (!destination) return session;
    const exercises = [...destination.exercises];
    const index = Math.min(Math.max(toIndex, 0), exercises.length);
    exercises.splice(index, 0, exercise);
    blocks = blocks.map((block) => (block.id === destination.id ? { ...block, exercises } : block));
  }

  blocks = blocks
    .filter((block) => block.exercises.length > 0)
    .map((block) => ({ ...retargetKind(block), openRound: null }));
  return reconcile({ ...session, blocks }, session);
}

export function applyBoardOrder(session: SetBlockSession, rows: readonly BoardRow[]): SetBlockSession {
  const knownBlocks = new Map(session.blocks.map((block) => [block.id, block]));
  const knownExercises = new Map(
    session.blocks.flatMap((block) => block.exercises.map((exercise) => [exercise.id, exercise] as const)),
  );
  const groups: { blockId: string; exerciseKeys: string[] }[] = [];
  const seenBlocks = new Set<string>();
  const leading: string[] = [];
  let current: { blockId: string; exerciseKeys: string[] } | null = null;

  for (const row of rows) {
    if (row.type === "block") {
      if (!knownBlocks.has(row.blockId) || seenBlocks.has(row.blockId)) continue;
      seenBlocks.add(row.blockId);
      current = { blockId: row.blockId, exerciseKeys: [] };
      groups.push(current);
      continue;
    }
    if (!row.exerciseKey || !knownExercises.has(row.exerciseKey)) continue;
    if (!current) {
      leading.push(row.exerciseKey);
      continue;
    }
    if (!current.exerciseKeys.includes(row.exerciseKey)) current.exerciseKeys.push(row.exerciseKey);
  }

  const first = groups[0];
  if (leading.length > 0 && first) {
    first.exerciseKeys = [...leading, ...first.exerciseKeys.filter((key) => !leading.includes(key))];
  }

  const blocks = groups.flatMap((group) => {
    const previous = knownBlocks.get(group.blockId);
    if (!previous) return [];
    const exercises = group.exerciseKeys.flatMap((key) => {
      const exercise = knownExercises.get(key);
      return exercise ? [exercise] : [];
    });
    if (exercises.length === 0) return [];
    return [{ ...retargetKind({ ...previous, exercises }), openRound: null }];
  });
  return reconcile({ ...session, blocks }, session);
}

export function boardRows(session: SetBlockSession): BoardRow[] {
  return session.blocks.flatMap((block) => [
    { key: `block:${block.id}`, type: "block" as const, blockId: block.id, exerciseKey: null },
    ...block.exercises.map((exercise) => ({
      key: `exercise:${exercise.id}`,
      type: "exercise" as const,
      blockId: block.id,
      exerciseKey: exercise.id,
    })),
  ]);
}

export function setDraft(session: SetBlockSession, exerciseKey: string, patch: Partial<SetDraft>): SetBlockSession {
  const current = session.drafts[exerciseKey] ?? { weight: "", reps: "" };
  return {
    ...session,
    drafts: {
      ...session.drafts,
      [exerciseKey]: {
        weight: patch.weight ?? current.weight,
        reps: patch.reps ?? current.reps,
      },
    },
  };
}

export function setActiveField(session: SetBlockSession, field: SetField): SetBlockSession {
  return { ...session, field };
}

export function commitActiveSet(session: SetBlockSession): CommitResult {
  const block = performing(session);
  const exercise = block?.exercises[session.exerciseIndex];
  if (!block || !exercise || session.rest.running || session.rest.ready) {
    return { session, saved: null, exercise: exercise ?? null };
  }
  const parsed = readDraft(session.drafts[exercise.id]);
  if (!parsed) return { session, saved: null, exercise };

  if (block.kind === "dropset") {
    const open = block.openRound ?? { entries: [], drops: [] };
    const saved: RoundEntry = { exerciseKey: exercise.id, ...parsed, setKind: "dropset" };
    const nextBlock: SetBlock = { ...block, openRound: { entries: open.entries, drops: [...open.drops, saved] } };
    return { session: replaceBlock(session, nextBlock), saved, exercise };
  }

  const saved: RoundEntry = { exerciseKey: exercise.id, ...parsed, setKind: "working" };
  if (block.kind === "straight") {
    const nextBlock: SetBlock = { ...block, rounds: [...block.rounds, { entries: [saved] }], openRound: null };
    return {
      session: {
        ...replaceBlock(session, nextBlock),
        field: "weight",
        rest: { running: false, secondsRemaining: block.restSeconds, ready: true },
      },
      saved,
      exercise,
    };
  }

  const open = block.openRound ?? { entries: [], drops: [] };
  const entries = [...open.entries.filter((entry) => entry.exerciseKey !== exercise.id), saved];
  const done = new Set(entries.map((entry) => entry.exerciseKey));
  const complete = block.exercises.every((item) => done.has(item.id));
  const nextIndex = complete ? session.exerciseIndex : Math.min(session.exerciseIndex + 1, block.exercises.length - 1);
  const nextBlock: SetBlock = { ...block, openRound: { entries, drops: [] } };
  return {
    session: {
      ...replaceBlock(session, nextBlock),
      exerciseIndex: nextIndex,
      field: "weight",
      rest: complete ? { running: false, secondsRemaining: block.restSeconds, ready: true } : idleRest(),
    },
    saved,
    exercise,
  };
}

export function finishDrop(session: SetBlockSession): SetBlockSession {
  const block = performing(session);
  if (!block || block.kind !== "dropset" || session.rest.ready || session.rest.running) return session;
  if ((block.openRound?.drops.length ?? 0) === 0) return session;
  return { ...session, rest: { running: false, secondsRemaining: block.restSeconds, ready: true } };
}

export function startRest(session: SetBlockSession, now = Date.now()): SetBlockSession {
  if (!session.rest.ready || session.rest.running) return session;
  const block = performing(session);
  if (!block) return session;
  const closed = block.kind === "straight" ? block : closeOpenRound(block);
  return {
    ...replaceBlock(session, closed),
    exerciseIndex: 0,
    field: "weight",
    drafts: prefillDrafts(session.drafts, closed),
    rest: {
      running: true,
      secondsRemaining: closed.restSeconds,
      ready: false,
      endsAt: now + closed.restSeconds * 1000,
    },
  };
}

export function skipRest(session: SetBlockSession): SetBlockSession {
  const block = performing(session);
  if (!block) return session;
  if (!session.rest.ready && !session.rest.running) return session;
  const closed = session.rest.running || block.kind === "straight" ? block : closeOpenRound(block);
  return {
    ...replaceBlock(session, closed),
    exerciseIndex: 0,
    field: "weight",
    drafts: prefillDrafts(session.drafts, closed),
    rest: idleRest(),
  };
}

export function tickRest(session: SetBlockSession): SetBlockSession {
  if (!session.rest.running) return session;
  if (session.rest.secondsRemaining <= 1) return { ...session, rest: idleRest() };
  return { ...session, rest: { ...session.rest, secondsRemaining: session.rest.secondsRemaining - 1 } };
}

/** Moves a running timer to the second that contains `now`, using its wall-clock deadline. */
export function syncRest(session: SetBlockSession, now: number): SetBlockSession {
  if (!session.rest.running) return session;
  const endsAt = session.rest.endsAt;
  if (endsAt == null) return tickRest(session);
  const remainingMs = endsAt - now;
  if (remainingMs <= 0) return { ...session, rest: idleRest() };
  const secondsRemaining = Math.ceil(remainingMs / 1000);
  if (secondsRemaining === session.rest.secondsRemaining) return session;
  return { ...session, rest: { ...session.rest, secondsRemaining } };
}

/** Delay until the next displayed second of a wall-clock rest deadline. */
export function restTickDelay(endsAt: number | null | undefined, now: number): number {
  if (endsAt == null) return 1000;
  const untilBoundary = (endsAt - now) % 1000;
  return untilBoundary <= 0 ? 1000 : untilBoundary;
}

export function performView(session: SetBlockSession): PerformView | null {
  const block = performing(session);
  if (!block) return null;
  const logged = new Map<string, RoundEntry>();
  for (const entry of block.openRound?.entries ?? []) logged.set(entry.exerciseKey, entry);
  for (const entry of block.openRound?.drops ?? []) logged.set(entry.exerciseKey, entry);
  const exercises = block.exercises.map((exercise, index) => ({
    exercise,
    letter: exerciseLetter(index),
    active: index === session.exerciseIndex && !session.rest.ready && !session.rest.running,
    logged: logged.get(exercise.id) ?? null,
    draft: session.drafts[exercise.id] ?? { weight: "", reps: "" },
  }));
  const active = exercises[session.exerciseIndex];
  const roundNumber = block.rounds.length + 1;
  const dropNumber = (block.openRound?.drops.length ?? 0) + 1;
  const prompt = session.rest.running
    ? `Rest ${formatRest(session.rest.secondsRemaining)}`
    : session.rest.ready
      ? "Round complete. Start rest before the next set."
      : !active
        ? "Choose an exercise."
        : block.kind === "superset"
          ? `Set ${roundNumber} · Exercise ${active.letter} · ${active.exercise.name}`
          : block.kind === "dropset"
            ? `Drop ${dropNumber} · ${active.exercise.name}`
            : `Set ${roundNumber} · ${active.exercise.name}`;
  return {
    block,
    roundNumber,
    exercises,
    prompt,
    canCommit: canCommit(session),
    canStartRest: session.rest.ready && !session.rest.running,
    canFinishDrop: block.kind === "dropset" && (block.openRound?.drops.length ?? 0) > 0 && !session.rest.ready && !session.rest.running,
    restReason: restReason(session),
  };
}

export function restReason(session: SetBlockSession): string {
  const block = performing(session);
  if (!block) return "Choose a set block.";
  if (session.rest.running) return "Rest is running.";
  if (session.rest.ready) return "Rest is ready.";
  if (block.kind === "superset") {
    const done = new Set((block.openRound?.entries ?? []).map((entry) => entry.exerciseKey));
    const pendingIndex = block.exercises.findIndex((exercise) => !done.has(exercise.id));
    const pending = block.exercises[pendingIndex];
    return pending ? `Log Exercise ${exerciseLetter(pendingIndex)} before rest.` : "Log the superset before rest.";
  }
  if (block.kind === "dropset") {
    return (block.openRound?.drops.length ?? 0) === 0 ? "Log a drop before rest." : "Finish the drop-set before rest.";
  }
  return "Log the set before rest.";
}

function canCommit(session: SetBlockSession): boolean {
  const block = performing(session);
  const exercise = block?.exercises[session.exerciseIndex];
  if (!block || !exercise || session.rest.running || session.rest.ready) return false;
  return readDraft(session.drafts[exercise.id]) !== null;
}

function performing(session: SetBlockSession): SetBlock | null {
  return session.blocks.find((block) => block.id === session.performingBlockId) ?? null;
}

function replaceBlock(session: SetBlockSession, block: SetBlock): SetBlockSession {
  return { ...session, blocks: session.blocks.map((item) => (item.id === block.id ? block : item)) };
}

function roundsForExercise(block: SetBlock, exerciseId: string): RoundLog[] {
  return block.rounds.flatMap((round) => {
    const entries = round.entries.filter((entry) => entry.exerciseKey === exerciseId);
    return entries.length > 0 ? [{ entries }] : [];
  });
}

function closeOpenRound(block: SetBlock): SetBlock {
  const entries = block.kind === "dropset" ? (block.openRound?.drops ?? []) : (block.openRound?.entries ?? []);
  if (entries.length === 0) return { ...block, openRound: null };
  return { ...block, rounds: [...block.rounds, { entries }], openRound: null };
}

function retargetKind(block: SetBlock): SetBlock {
  if (block.exercises.length >= 2) return { ...block, kind: "superset" };
  if (block.kind === "superset" || block.kind === "dropset") return { ...block, kind: "straight" };
  return block;
}

function reconcile(session: SetBlockSession, previous: SetBlockSession): SetBlockSession {
  const performingId = session.performingBlockId;
  const block = session.blocks.find((item) => item.id === performingId) ?? null;
  const prior = previous.blocks.find((item) => item.id === performingId) ?? null;
  if (!block || !prior) {
    return { ...session, performingBlockId: block ? performingId : null, exerciseIndex: 0, rest: idleRest() };
  }
  if (sameStructure(prior, block)) return session;
  const done = new Set((block.openRound?.entries ?? []).map((entry) => entry.exerciseKey));
  const nextIndex = block.exercises.findIndex((exercise) => !done.has(exercise.id));
  const complete = block.kind === "superset" && nextIndex === -1 && block.exercises.length > 1;
  return {
    ...session,
    exerciseIndex: complete ? 0 : Math.max(nextIndex, 0),
    rest: complete ? { running: false, secondsRemaining: block.restSeconds, ready: true } : idleRest(),
  };
}

function sameStructure(left: SetBlock, right: SetBlock): boolean {
  return (
    left.kind === right.kind &&
    left.exercises.map((exercise) => exercise.id).join("|") === right.exercises.map((exercise) => exercise.id).join("|")
  );
}

function prefillDrafts(drafts: Record<string, SetDraft>, block: SetBlock): Record<string, SetDraft> {
  const last = block.rounds.at(-1);
  const next = { ...drafts };
  for (const exercise of block.exercises) {
    const entry = last?.entries.find((item) => item.exerciseKey === exercise.id);
    const current = next[exercise.id] ?? { weight: "", reps: "8" };
    next[exercise.id] = {
      weight: entry ? String(entry.weightKg) : current.weight,
      reps: entry ? String(entry.reps) : current.reps || "8",
    };
  }
  return next;
}

function readDraft(draft: SetDraft | undefined): { weightKg: number; reps: number } | null {
  if (!draft || draft.weight.trim() === "" || draft.reps.trim() === "") return null;
  const weightKg = Number(draft.weight);
  const reps = Number(draft.reps);
  if (!Number.isFinite(weightKg) || weightKg < 0 || weightKg > 9999) return null;
  if (!Number.isInteger(reps) || reps < 1 || reps > 1000) return null;
  return { weightKg: Math.round(weightKg * 100) / 100, reps };
}
