"use client";

import { useSandbox } from "@ironmacro/db";

import { notifyDashboardRefresh } from "@/lib/dashboard-refresh";

export function SandboxPill() {
  const active = useSandbox((state) => state.isSandboxMode);

  function enter() {
    useSandbox.getState().enterSandbox();
    notifyDashboardRefresh();
  }

  function exit() {
    useSandbox.getState().exitSandbox();
    notifyDashboardRefresh();
  }

  if (!active) {
    return (
      <button
        type="button"
        onClick={enter}
        className="inline-flex h-6 shrink-0 items-center rounded-full border border-zinc-800 bg-black/60 px-2.5 font-mono text-[10px] tracking-[0.14em] text-zinc-400 uppercase hover:border-zinc-700 hover:text-zinc-100"
      >
        Practice
      </button>
    );
  }

  return (
    <div className="inline-flex h-6 shrink-0 items-center gap-2 rounded-full bg-zinc-100 py-0.5 pr-0.5 pl-2.5 font-mono text-[10px] tracking-[0.14em] text-black uppercase">
      <span>Sandbox · Unsaved practice data</span>
      <button
        type="button"
        onClick={exit}
        className="inline-flex h-5 items-center rounded-full bg-black px-2 text-zinc-100 uppercase"
      >
        Exit & reset
      </button>
    </div>
  );
}
