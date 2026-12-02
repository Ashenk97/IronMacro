"use client";

import type { TimeHorizon } from "@ironmacro/db";
import { useEffect, useState } from "react";

import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import {
  loadDashboardTraining,
  type DashboardTrainingResult,
  type DashboardTrainingSet,
  type MacroAverage,
} from "@/lib/dashboard-training";

const EMPTY_MACROS: MacroAverage = {
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  daysWithLogs: 0,
};

export function useDashboardTraining(): {
  ready: boolean;
  horizon: TimeHorizon;
  sets: DashboardTrainingSet[];
  macros: MacroAverage;
  configured: boolean;
  signedIn: boolean;
  notice: string | null;
  start: string | null;
  end: string;
} {
  const horizon = useDashboardFilterStore((state) => state.horizon);
  const [result, setResult] = useState<DashboardTrainingResult | null>(null);
  const [readyHorizon, setReadyHorizon] = useState<TimeHorizon | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    void loadDashboardTraining(horizon)
      .then((next) => {
        if (cancelled) return;
        setResult(next);
        setReadyHorizon(horizon);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setResult({
          sets: [],
          macros: EMPTY_MACROS,
          configured: false,
          signedIn: false,
          notice: error instanceof Error ? error.message : "Could not load training data.",
          start: null,
          end: new Date().toISOString().slice(0, 10),
        });
        setReadyHorizon(horizon);
      });
    return () => {
      cancelled = true;
    };
  }, [horizon]);

  return {
    ready: result != null && readyHorizon === horizon,
    horizon,
    sets: result?.sets ?? [],
    macros: result?.macros ?? EMPTY_MACROS,
    configured: result?.configured ?? false,
    signedIn: result?.signedIn ?? false,
    notice: result?.notice ?? null,
    start: result?.start ?? null,
    end: result?.end ?? "",
  };
}
