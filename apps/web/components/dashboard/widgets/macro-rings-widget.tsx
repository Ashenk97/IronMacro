"use client";

import { dailyMacros, DEFAULT_MACRO_TARGETS, formatMacro, TIME_HORIZON_LABELS } from "@ironmacro/db";
import { useMemo } from "react";

import { useDashboardTrainingData } from "@/components/dashboard/dashboard-training-context";
import { MacroRings } from "@/components/macro-rings";
import { Measure } from "@/components/measure";

export function MacroRingsWidget() {
  const { ready, macros, horizon, notice } = useDashboardTrainingData();

  const summary = useMemo(() => {
    const meal = {
      id: 1,
      calories: macros.calories,
      protein: macros.protein,
      carbs: macros.carbs,
      fat: macros.fat,
    };
    const consumed = macros.daysWithLogs > 0 ? new Set([1]) : new Set<number>();
    return dailyMacros([meal], consumed, DEFAULT_MACRO_TARGETS);
  }, [macros]);

  if (!ready) {
    return <p className="text-sm text-muted-foreground">Loading macros…</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">
        Avg / day · {TIME_HORIZON_LABELS[horizon]}
        {macros.daysWithLogs > 0 ? ` · ${macros.daysWithLogs} logged days` : ""}
      </p>
      <MacroRings summary={summary} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <AvgStat label="kcal" value={formatMacro(macros.calories)} unit="kcal" />
        <AvgStat label="protein" value={formatMacro(macros.protein)} unit="g" />
        <AvgStat label="carbs" value={formatMacro(macros.carbs)} unit="g" />
        <AvgStat label="fat" value={formatMacro(macros.fat)} unit="g" />
      </div>
      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
    </div>
  );
}

function AvgStat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <p className="flex flex-col gap-1">
      <span className="text-unit text-muted-foreground">{label}</span>
      <Measure value={value} unit={unit} size="sm" />
    </p>
  );
}
