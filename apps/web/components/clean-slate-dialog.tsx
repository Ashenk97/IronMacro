"use client";

import { CLEAN_SLATE_GUARANTEE, starterRemovalNames, useStarterTemplates } from "@ironmacro/db";
import { useEffect, useState } from "react";

import { loadStarterRemovalNames, purgeSelectedStarters } from "@/lib/starter-import";

export function CleanSlateDialog() {
  const dismiss = useStarterTemplates((state) => state.dismissCleanSlate);
  const splitName = useStarterTemplates((state) => state.split?.name ?? null);
  const recipeName = useStarterTemplates((state) => state.batch?.name ?? null);
  const [names, setNames] = useState<string[]>(() =>
    starterRemovalNames({ templates: [], recipes: [] }, { splitName, recipeName }),
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadStarterRemovalNames().then((next) => {
      if (!cancelled) setNames(next);
    });
    return () => {
      cancelled = true;
    };
  }, [splitName, recipeName]);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      await purgeSelectedStarters();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clean-slate-title"
        className="flex w-full max-w-xl flex-col gap-5 border border-zinc-800 bg-[#0A0A0A] p-5"
      >
        <div className="flex flex-col gap-1">
          <p id="clean-slate-title" className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">
            Clean slate
          </p>
          <p className="text-sm text-zinc-400">These starter items will be removed.</p>
        </div>
        <ul className="flex flex-col gap-2">
          {names.map((name) => (
            <li key={name} className="font-mono text-[12px] tracking-[0.08em] text-zinc-100 tabular-nums">
              {name}
            </li>
          ))}
        </ul>
        <p className="border border-zinc-800 px-3 py-2 font-mono text-[10px] leading-5 tracking-[0.12em] text-zinc-300 uppercase">
          {CLEAN_SLATE_GUARANTEE}
        </p>
        <div className="flex flex-col gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
            className="border border-zinc-800 px-4 py-3 font-mono text-[11px] tracking-[0.16em] text-zinc-300 uppercase hover:border-zinc-600 disabled:pointer-events-none disabled:opacity-40"
          >
            CLEAN SLATE
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="bg-transparent px-4 py-2 font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase hover:text-zinc-200"
          >
            CANCEL
          </button>
        </div>
      </div>
    </div>
  );
}
