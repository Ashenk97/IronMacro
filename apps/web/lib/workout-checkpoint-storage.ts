import { WORKOUT_CHECKPOINT_KEY, type WorkoutStateStorage } from "@ironmacro/db";

export const browserWorkoutStorage: WorkoutStateStorage = {
  async read() {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(WORKOUT_CHECKPOINT_KEY);
  },
  async write(value) {
    window.localStorage.setItem(WORKOUT_CHECKPOINT_KEY, value);
  },
  async remove() {
    window.localStorage.removeItem(WORKOUT_CHECKPOINT_KEY);
  },
};
