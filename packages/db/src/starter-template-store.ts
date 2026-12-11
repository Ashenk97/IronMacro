import { create } from "zustand";

import {
  HYPERTROPHY_PPL_DAYS,
  HYPERTROPHY_PPL_NAME,
  HYPERTROPHY_PPL_SLUG,
  OVERNIGHT_OATS_JARS,
  OVERNIGHT_OATS_NAME,
  OVERNIGHT_OATS_PER_JAR_TOTALS,
  overnightOatsJarLines,
  type MacroTotals,
} from "../starter-templates.ts";

export const STARTER_TEMPLATES_LOADED = "STARTER TEMPLATES LOADED";
export const CLEAN_SLATE_COMPLETE = "CLEAN SLATE COMPLETE · CUSTOM DATA PRESERVED";
export const CLEAN_SLATE_GUARANTEE =
  "YOUR WORKOUT LOGS, MEALS, SUPPLEMENTS & CUSTOM RECIPES WILL NOT BE TOUCHED.";

export const STARTER_TEMPLATE_CARDS = [
  {
    id: "split",
    title: "HYPERTROPHY PPL SPLIT",
    detail: "3 DAYS · 15 MOVEMENTS · 8–15 REPS",
  },
  {
    id: "recipe",
    title: "5-JAR BATCH MEAL PREP",
    detail: "5 JARS · OVERNIGHT OATS · PER-JAR MACROS",
  },
] as const;

export interface StarterSelection {
  split: boolean;
  recipe: boolean;
}

export interface HydratedSplitExercise {
  name: string;
  sets: number;
  repMin: number;
  repMax: number;
  rpe: number;
}

export interface HydratedSplitDay {
  key: string;
  name: string;
  exercises: HydratedSplitExercise[];
}

export interface HydratedSplit {
  slug: string;
  name: string;
  days: HydratedSplitDay[];
}

export interface StagedJarLine {
  id: number;
  name: string;
  amount: number;
  unit: "g" | "ml";
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface StagedBatch {
  name: string;
  jars: number;
  lines: StagedJarLine[];
  perJar: MacroTotals;
}

export interface StarterHydration {
  split: HydratedSplit | null;
  batch: StagedBatch | null;
}

interface StarterTemplateStore {
  offerOpen: boolean;
  cleanSlateOpen: boolean;
  purgePending: boolean;
  /** Bumps when a clean slate clears the staged batch so open grids drop those lines. */
  batchEpoch: number;
  toast: string | null;
  split: HydratedSplit | null;
  batch: StagedBatch | null;
  openOffer: () => void;
  dismissOffer: () => void;
  openCleanSlate: () => void;
  dismissCleanSlate: () => void;
  clearToast: () => void;
  /** Local rows appear before the network write. Unselected datasets stay as they were. */
  hydrate: (selection: StarterSelection) => StarterHydration;
  /** Drops the local starter split and batch immediately. The network delete follows. */
  applyCleanSlate: () => void;
}

export const useStarterTemplates = create<StarterTemplateStore>((set, get) => ({
  offerOpen: false,
  cleanSlateOpen: false,
  purgePending: false,
  batchEpoch: 0,
  toast: null,
  split: null,
  batch: null,
  openOffer: () => set({ offerOpen: true, toast: null }),
  dismissOffer: () => set({ offerOpen: false }),
  openCleanSlate: () => set({ cleanSlateOpen: true, toast: null }),
  dismissCleanSlate: () => set({ cleanSlateOpen: false }),
  clearToast: () => set({ toast: null }),
  hydrate(selection) {
    const split = selection.split ? optimisticSplit() : get().split;
    const batch = selection.recipe ? optimisticBatch() : get().batch;
    set({
      offerOpen: false,
      purgePending: false,
      toast: STARTER_TEMPLATES_LOADED,
      split,
      batch,
    });
    return { split, batch };
  },
  applyCleanSlate() {
    set((state) => ({
      offerOpen: false,
      cleanSlateOpen: false,
      purgePending: true,
      batchEpoch: state.batchEpoch + 1,
      toast: CLEAN_SLATE_COMPLETE,
      split: null,
      batch: null,
    }));
  },
}));

export function optimisticSplit(): HydratedSplit {
  return {
    slug: HYPERTROPHY_PPL_SLUG,
    name: HYPERTROPHY_PPL_NAME,
    days: HYPERTROPHY_PPL_DAYS.map((day) => ({
      key: day.key,
      name: day.name,
      exercises: day.exercises.map((exercise) => ({
        name: exercise.name,
        sets: exercise.sets,
        repMin: exercise.repMin,
        repMax: exercise.repMax,
        rpe: exercise.rpe,
      })),
    })),
  };
}

export function optimisticBatch(): StagedBatch {
  return {
    name: OVERNIGHT_OATS_NAME,
    jars: OVERNIGHT_OATS_JARS,
    perJar: OVERNIGHT_OATS_PER_JAR_TOTALS,
    lines: overnightOatsJarLines().map((line, index) => ({
      id: -(index + 1),
      name: line.name,
      amount: line.amount,
      unit: line.unit,
      servingSize: line.servingSize,
      servingUnit: line.servingUnit,
      calories: line.calories,
      protein: line.protein,
      carbs: line.carbs,
      fat: line.fat,
      fiber: line.fiber,
    })),
  };
}

/** Keep a pending offline import if a later selection adds the other template. */
export function mergeStarterSelection(
  pending: StarterSelection | null,
  next: StarterSelection,
): StarterSelection {
  if (!pending) return { split: next.split, recipe: next.recipe };
  return {
    split: pending.split || next.split,
    recipe: pending.recipe || next.recipe,
  };
}
