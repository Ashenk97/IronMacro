"use client";

import type { TimeHorizon } from "@ironmacro/db";
import { useEffect, useState } from "react";

import { DASHBOARD_REFRESH_EVENT, type DashboardRefreshDetail } from "@/lib/dashboard-refresh";
import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import {
  loadDashboardTraining,
  type DashboardTrainingResult,
  type DashboardTrainingSet,
  type MacroAverage,
} from "@/lib/dashboard-training";
import { localDateISO } from "@/lib/nutrition";
import { applyMealToAverage } from "@/lib/telemetry";

function applyRefresh(
  current: DashboardTrainingResult | null,
  detail: DashboardRefreshDetail,
): DashboardTrainingResult | null {
  if (!current) return current;
  let next = current;
  if (detail.meal) {
    next = { ...next, macros: applyMealToAverage(next.macros, detail.meal) };
  }
  if (detail.set) {
    const set: DashboardTrainingSet = {
      id: -Date.now(),
      performedOn: localDateISO(),
      weightKg: detail.set.weightKg,
      reps: detail.set.reps,
      setKind: "working",
      muscles: [],
      exerciseId: detail.set.exerciseId,
      exerciseName: detail.set.exerciseName,
      isPr: false,
      prType: null,
      createdAt: new Date().toISOString(),
    };
    next = { ...next, sets: [...next.sets, set] };
  }
  return next;
}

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
    let generation = 0;

    async function load() {
      const current = ++generation;
      try {
        const next = await loadDashboardTraining(horizon);
        if (current !== generation) return;
        setResult(next);
        setReadyHorizon(horizon);
      } catch (error: unknown) {
        if (current !== generation) return;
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
      }
    }

    function onRefresh(event: Event) {
      const detail = event instanceof CustomEvent ? (event.detail as DashboardRefreshDetail | undefined) : undefined;
      if (detail?.meal || detail?.set) {
        setResult((current) => applyRefresh(current, detail));
      }
      void load();
    }

    void load();
    window.addEventListener(DASHBOARD_REFRESH_EVENT, onRefresh);
    return () => {
      generation += 1;
      window.removeEventListener(DASHBOARD_REFRESH_EVENT, onRefresh);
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
