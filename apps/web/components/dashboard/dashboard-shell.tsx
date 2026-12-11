"use client";

import { brand } from "@ironmacro/config";
import {
  DEFAULT_DASHBOARD_LAYOUT,
  parseDashboardLayout,
  type DashboardLayout,
} from "@ironmacro/db";
import { useCallback, useEffect, useRef, useState } from "react";

import { BentoGrid } from "@/components/dashboard/bento-grid";
import { WeeklyCheckIn } from "@/components/dashboard/weekly-check-in";
import { DashboardTrainingProvider } from "@/components/dashboard/dashboard-training-context";
import { TimeHorizonScrubber } from "@/components/dashboard/time-horizon-scrubber";
import { CustomExerciseCreator } from "@/components/custom-exercise-creator";
import { ShortcutSheet } from "@/components/shortcut-sheet";
import { CoreDashboardTour } from "@/components/tour/core-dashboard-tour";
import { loadDashboardLayout, saveDashboardLayout } from "@/lib/dashboard-layout-store";
import { cn } from "cn";

export function DashboardShell({
  configured,
  notice,
}: {
  configured: boolean;
  notice?: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [layout, setLayout] = useState<DashboardLayout>(() =>
    parseDashboardLayout(DEFAULT_DASHBOARD_LAYOUT),
  );
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadDashboardLayout().then((result) => {
      if (cancelled) return;
      setLayout(result.layout);
      setSaveNotice(result.notice);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback((next: DashboardLayout) => {
    setLayout(next);
    if (saveTimer.current != null) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void saveDashboardLayout(next).then((result) => setSaveNotice(result.notice));
    }, 400);
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimer.current != null) window.clearTimeout(saveTimer.current);
    };
  }, []);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex max-w-xl flex-col gap-3">
          <p className="text-meta text-muted-foreground">{brand.name}</p>
          <h1 className="text-page-title">Dashboard</h1>
          <p className="text-muted-foreground">
            {notice ??
              (configured
                ? "Macros, training volume, and prep in one customizable grid."
                : "Supabase is not configured yet. Add the project URL and publishable key to apps/web/.env.local.")}
          </p>
          {saveNotice ? <p className="text-sm text-muted-foreground">{saveNotice}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <CustomExerciseCreator />
          <button
            type="button"
            aria-pressed={editing}
            onClick={() => setEditing((current) => !current)}
            className={cn(
              "self-start rounded-full border px-4 py-2 font-mono text-[11px] tracking-[0.14em] uppercase transition-colors",
              editing
                ? "border-accent bg-accent/10 text-accent"
                : "border-zinc-800 text-zinc-400 hover:text-zinc-200",
            )}
          >
            {editing ? "Done" : "Customize grid"}
          </button>
        </div>
      </header>

      <ShortcutSheet />
      <WeeklyCheckIn />
      <DashboardTrainingProvider>
        <div className="flex flex-col gap-5">
          <TimeHorizonScrubber />
          {!ready ? (
            <p className="text-sm text-muted-foreground">Loading layout…</p>
          ) : (
            <>
              <CoreDashboardTour />
              <BentoGrid layout={layout} editing={editing} onChange={persist} />
            </>
          )}
        </div>
      </DashboardTrainingProvider>

      {editing ? (
        <p className="text-sm text-muted-foreground">
          Drag the handle to reorder. Tap the span chip to cycle 1×1 → 2×1 → 2×2. Layout syncs to your
          profile when signed in.
        </p>
      ) : null}
    </div>
  );
}
