"use client";

import {
  createWorkoutCheckpointController,
  type WorkoutCheckpoint,
  type WorkoutCheckpointController,
  type WorkoutStateStorage,
} from "@ironmacro/db";
import { useEffect, useRef, useState } from "react";

export function useWorkoutCheckpoint(storage: WorkoutStateStorage): {
  offer: WorkoutCheckpoint | null;
  resume: () => void;
  discard: () => void;
} {
  const [offer, setOffer] = useState<WorkoutCheckpoint | null>(null);
  const actions = useRef<Pick<WorkoutCheckpointController, "resume" | "discard">>({
    resume: () => undefined,
    discard: () => undefined,
  });

  useEffect(() => {
    const controller = createWorkoutCheckpointController(storage);
    actions.current = controller;
    const stop = controller.subscribe(() => setOffer(controller.getOffer()));
    void controller.init();
    return () => {
      stop();
      controller.destroy();
    };
  }, [storage]);

  return {
    offer,
    resume: () => actions.current.resume(),
    discard: () => actions.current.discard(),
  };
}
