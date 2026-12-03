"use client";

import { isSupabaseConfigured } from "@ironmacro/db";
import { useEffect, useState } from "react";

import { CommandPaletteTrigger } from "@/components/command-palette-trigger";
import { SandboxPill } from "@/components/sandbox-pill";
import { QuickLogDrawer } from "@/components/quick-log-drawer";
import { DASHBOARD_REFRESH_EVENT, type DashboardRefreshDetail } from "@/lib/dashboard-refresh";
import { QUICK_LOG_EVENT } from "@/lib/shortcut-sheet";
import { createClient } from "@/lib/supabase/client";
import { loadTodayBudget, type TodayBudget } from "@/lib/telemetry-budget";
import { activeSplit, formatBudget, formatSplit } from "@/lib/telemetry";
import { cn } from "cn";

const EMPTY_BUDGET: TodayBudget = { signedIn: false, proteinLeft: null, calorieLeft: null };

export function TelemetryBar() {
  const [open, setOpen] = useState(false);
  const live = useRealtimeLive();

  useEffect(() => {
    function onQuickLog() {
      setOpen(true);
    }
    window.addEventListener(QUICK_LOG_EVENT, onQuickLog);
    return () => window.removeEventListener(QUICK_LOG_EVENT, onQuickLog);
  }, []);
  const split = useActiveSplit();
  const budget = useBudgetLabel();

  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto font-mono text-[11px] tracking-[0.14em] text-zinc-300 uppercase tabular-nums">
        <SandboxPill />
        <Divider />
        <Status live={live} />
        <Divider />
        <span className="shrink-0">{split}</span>
        <Divider />
        <span className="shrink-0">{budget}</span>
        <Divider />
        <CommandPaletteTrigger />
      </div>
      <button
        id="telemetry-quick-log"
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-6 shrink-0 items-center rounded-full border border-zinc-800 bg-black/60 px-2.5 font-mono text-[10px] tracking-[0.14em] text-zinc-100 uppercase hover:border-zinc-700"
      >
        + Quick log
      </button>
      <QuickLogDrawer open={open} onOpenChange={setOpen} />
    </>
  );
}

function Status({ live }: { live: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5" role="status">
      <span className={cn("text-[10px]", live ? "text-accent" : "text-zinc-600")} aria-hidden>
        ●
      </span>
      {live ? "Live" : "Off"}
    </span>
  );
}

function Divider() {
  return <span aria-hidden className="h-3 w-px shrink-0 bg-zinc-800" />;
}

function useRealtimeLive(): boolean {
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (
      !isSupabaseConfigured(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      )
    ) {
      return;
    }
    const supabase = createClient();
    const channel = supabase.channel("ironmacro-telemetry");
    channel.subscribe((status) => {
      setLive(status === "SUBSCRIBED");
    });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  return live;
}

function useActiveSplit(): string {
  const [label, setLabel] = useState("— · WEEK —");
  useEffect(() => {
    setLabel(formatSplit(activeSplit()));
  }, []);
  return label;
}

function useBudgetLabel(): string {
  const [budget, setBudget] = useState<TodayBudget>(EMPTY_BUDGET);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const next = await loadTodayBudget();
      if (!cancelled) setBudget(next);
    }
    function onRefresh(event: Event) {
      const detail = event instanceof CustomEvent ? (event.detail as DashboardRefreshDetail | undefined) : undefined;
      if (detail?.meal) {
        setBudget((current) => {
          if (!current.signedIn || current.proteinLeft == null || current.calorieLeft == null) return current;
          return {
            ...current,
            proteinLeft: Math.max(0, current.proteinLeft - detail.meal!.protein),
            calorieLeft: Math.max(0, current.calorieLeft - detail.meal!.calories),
          };
        });
      }
      void load();
    }
    void load();
    window.addEventListener(DASHBOARD_REFRESH_EVENT, onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener(DASHBOARD_REFRESH_EVENT, onRefresh);
    };
  }, []);

  if (budget.proteinLeft == null || budget.calorieLeft == null) return "— G PRO · — KCAL";
  return formatBudget(budget.proteinLeft, budget.calorieLeft);
}
