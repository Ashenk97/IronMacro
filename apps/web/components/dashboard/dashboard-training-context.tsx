"use client";

import type { TimeHorizon } from "@ironmacro/db";
import { createContext, useContext, type ReactNode } from "react";

import { useDashboardTraining } from "@/hooks/use-dashboard-training";
import type { DashboardTrainingSet, MacroAverage } from "@/lib/dashboard-training";

interface DashboardTrainingContextValue {
  ready: boolean;
  horizon: TimeHorizon;
  sets: DashboardTrainingSet[];
  macros: MacroAverage;
  configured: boolean;
  signedIn: boolean;
  notice: string | null;
  start: string | null;
  end: string;
}

const DashboardTrainingContext = createContext<DashboardTrainingContextValue | null>(null);

export function DashboardTrainingProvider({ children }: { children: ReactNode }) {
  const value = useDashboardTraining();
  return (
    <DashboardTrainingContext.Provider value={value}>{children}</DashboardTrainingContext.Provider>
  );
}

export function useDashboardTrainingData(): DashboardTrainingContextValue {
  const value = useContext(DashboardTrainingContext);
  if (!value) {
    throw new Error("useDashboardTrainingData must be used inside DashboardTrainingProvider.");
  }
  return value;
}
