import AsyncStorage from "@react-native-async-storage/async-storage";
import { WORKOUT_CHECKPOINT_KEY, type WorkoutStateStorage } from "@ironmacro/db";

export const asyncWorkoutStorage: WorkoutStateStorage = {
  read: () => AsyncStorage.getItem(WORKOUT_CHECKPOINT_KEY),
  write: (value) => AsyncStorage.setItem(WORKOUT_CHECKPOINT_KEY, value),
  remove: () => AsyncStorage.removeItem(WORKOUT_CHECKPOINT_KEY),
};
