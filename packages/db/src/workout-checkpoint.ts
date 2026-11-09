import { formatRest, type SetBlockSession } from "./set-blocks.ts";
import { useSetBlocks } from "./set-block-store.ts";

export const WORKOUT_CHECKPOINT_KEY = "ironmacro.workout-checkpoint";

export interface WorkoutCheckpoint {
  version: 1;
  savedAt: number;
  session: SetBlockSession;
}

export interface WorkoutStateStorage {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  remove(): Promise<void>;
}

export interface WorkoutResumePreview {
  exerciseName: string;
  completedSets: number;
  restRemainingMs: number | null;
}

export interface WorkoutCheckpointController {
  init(): Promise<void>;
  resume(now?: number): void;
  discard(): void;
  getOffer(): WorkoutCheckpoint | null;
  subscribe(listener: () => void): () => void;
  destroy(): void;
}

export function sessionIsActive(session: SetBlockSession): boolean {
  return (
    session.blocks.length > 0 ||
    session.performingBlockId != null ||
    session.rest.running ||
    session.rest.ready
  );
}

export function captureCheckpoint(session: SetBlockSession, now: number): WorkoutCheckpoint {
  return { version: 1, savedAt: now, session };
}

export function serializeCheckpoint(checkpoint: WorkoutCheckpoint): string {
  return JSON.stringify(checkpoint);
}

export function parseCheckpoint(raw: string | null): WorkoutCheckpoint | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!isCheckpoint(value)) return null;
    return value;
  } catch {
    return null;
  }
}

export function rehydrateSession(checkpoint: WorkoutCheckpoint, now: number): SetBlockSession {
  const session = JSON.parse(JSON.stringify(checkpoint.session)) as SetBlockSession;
  if (!session.rest.running) return session;
  const endsAt = session.rest.endsAt ?? checkpoint.savedAt + session.rest.secondsRemaining * 1000;
  const remainingMs = endsAt - now;
  if (remainingMs <= 0) {
    return { ...session, rest: { running: false, secondsRemaining: 0, ready: false } };
  }
  return {
    ...session,
    rest: {
      ...session.rest,
      running: true,
      ready: false,
      endsAt,
      secondsRemaining: Math.ceil(remainingMs / 1000),
    },
  };
}

export function describeCheckpoint(checkpoint: WorkoutCheckpoint, now: number): WorkoutResumePreview {
  const session = rehydrateSession(checkpoint, now);
  const block =
    session.blocks.find((item) => item.id === session.performingBlockId) ?? session.blocks[0] ?? null;
  const exercise = block?.exercises[session.performingBlockId ? session.exerciseIndex : 0] ?? block?.exercises[0];
  let completedSets = 0;
  for (const item of session.blocks) {
    for (const round of item.rounds) completedSets += round.entries.length;
    completedSets += item.openRound?.entries.length ?? 0;
    completedSets += item.openRound?.drops.length ?? 0;
  }
  const restRemainingMs =
    session.rest.running && session.rest.endsAt != null ? Math.max(0, session.rest.endsAt - now) : null;
  return {
    exerciseName: exercise?.name ?? "Workout",
    completedSets,
    restRemainingMs,
  };
}

export function resumeWorkoutMessage(checkpoint: WorkoutCheckpoint, now: number): string {
  const preview = describeCheckpoint(checkpoint, now);
  const sets =
    preview.completedSets === 0
      ? "No sets are logged yet."
      : preview.completedSets === 1
        ? "1 set is logged."
        : `${preview.completedSets} sets are logged.`;
  const rest =
    preview.restRemainingMs != null && preview.restRemainingMs > 0
      ? ` Rest has ${formatRest(Math.ceil(preview.restRemainingMs / 1000))} left.`
      : "";
  return `${preview.exerciseName} is still in progress. ${sets}${rest}`;
}

export function createWorkoutCheckpointController(
  storage: WorkoutStateStorage,
  now: () => number = Date.now,
): WorkoutCheckpointController {
  let armed = false;
  let dead = false;
  let offer: WorkoutCheckpoint | null = null;
  const listeners = new Set<() => void>();

  const unsubscribe = useSetBlocks.subscribe((state, previous) => {
    if (dead || !armed || state.session === previous.session) return;
    void persist(state.session);
  });

  async function persist(session: SetBlockSession): Promise<void> {
    try {
      if (!sessionIsActive(session)) {
        await storage.remove();
        return;
      }
      await storage.write(serializeCheckpoint(captureCheckpoint(session, now())));
    } catch {
      // A full disk or a private-mode store should not interrupt logging.
    }
  }

  function emit(): void {
    if (dead) return;
    for (const listener of listeners) listener();
  }

  return {
    async init() {
      if (dead) return;
      let raw: string | null = null;
      try {
        raw = await storage.read();
      } catch {
        raw = null;
      }
      if (dead) return;
      const checkpoint = parseCheckpoint(raw);
      const live = useSetBlocks.getState().session;
      if (checkpoint && sessionIsActive(checkpoint.session) && !sessionIsActive(live)) {
        offer = checkpoint;
        emit();
        return;
      }
      if (raw && !checkpoint) {
        try {
          await storage.remove();
        } catch {
          // Ignore a store that cannot be cleared.
        }
      }
      if (dead) return;
      armed = true;
      emit();
    },

    resume(at = now()) {
      if (dead || !offer) return;
      const session = rehydrateSession(offer, at);
      offer = null;
      armed = true;
      useSetBlocks.getState().resume(session);
      emit();
    },

    discard() {
      if (dead) return;
      offer = null;
      armed = true;
      void storage.remove().catch(() => undefined);
      emit();
    },

    getOffer() {
      return offer;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    destroy() {
      dead = true;
      armed = false;
      unsubscribe();
      listeners.clear();
    },
  };
}
function isCheckpoint(value: unknown): value is WorkoutCheckpoint {
  if (!value || typeof value !== "object") return false;
  const record = value as { version?: unknown; savedAt?: unknown; session?: unknown };
  return record.version === 1 && typeof record.savedAt === "number" && Number.isFinite(record.savedAt) && isSession(record.session);
}

function isSession(value: unknown): value is SetBlockSession {
  if (!value || typeof value !== "object") return false;
  const session = value as SetBlockSession;
  return (
    Array.isArray(session.blocks) &&
    (session.performingBlockId === null || typeof session.performingBlockId === "string") &&
    typeof session.exerciseIndex === "number" &&
    (session.field === "weight" || session.field === "reps") &&
    !!session.drafts &&
    typeof session.drafts === "object" &&
    !!session.rest &&
    typeof session.rest.running === "boolean" &&
    typeof session.rest.secondsRemaining === "number" &&
    typeof session.rest.ready === "boolean"
  );
}
