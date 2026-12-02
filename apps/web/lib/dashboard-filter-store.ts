"use client";

import type { TimeHorizon, TrackedMuscleId } from "@ironmacro/db";
import { create } from "zustand";

interface DashboardFilterState {
  horizon: TimeHorizon;
  selectedMuscle: TrackedMuscleId | null;
  setHorizon: (horizon: TimeHorizon) => void;
  selectMuscle: (muscle: TrackedMuscleId | null) => void;
  toggleMuscle: (muscle: TrackedMuscleId) => void;
  clearMuscle: () => void;
}

export const useDashboardFilterStore = create<DashboardFilterState>((set, get) => ({
  horizon: "7d",
  selectedMuscle: null,
  setHorizon: (horizon) => set({ horizon }),
  selectMuscle: (selectedMuscle) => set({ selectedMuscle }),
  toggleMuscle: (muscle) =>
    set({ selectedMuscle: get().selectedMuscle === muscle ? null : muscle }),
  clearMuscle: () => set({ selectedMuscle: null }),
}));
