"use client";

import { brand } from "@ironmacro/config";
import {
  STARTER_TEMPLATE_CARDS,
  useStarterTemplates,
  type StarterSelection,
} from "@ironmacro/db";
import { useEffect, useState } from "react";

import { CleanSlateDialog } from "@/components/clean-slate-dialog";
import { importSelectedTemplates, restoreStarterSplit } from "@/lib/starter-import";

export function StarterTemplateModal() {
  const open = useStarterTemplates((state) => state.offerOpen);
  const cleanSlateOpen = useStarterTemplates((state) => state.cleanSlateOpen);
  const toast = useStarterTemplates((state) => state.toast);
  const clearToast = useStarterTemplates((state) => state.clearToast);

  useEffect(() => {
    void restoreStarterSplit();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(clearToast, 2200);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  return (
    <>
      {open ? <StarterTemplateDialog /> : null}
      {cleanSlateOpen ? <CleanSlateDialog /> : null}
      {toast ? (
        <div className="pointer-events-none fixed top-4 right-4 left-4 z-50 mx-auto max-w-sm">
          <div className="border border-zinc-800 bg-black px-4 py-3">
            <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-100 tabular-nums">{toast}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}

function StarterTemplateDialog() {
  const dismiss = useStarterTemplates((state) => state.dismissOffer);
  const [selection, setSelection] = useState<StarterSelection>({ split: true, recipe: true });
  const [busy, setBusy] = useState(false);

  async function commit() {
    if (busy || (!selection.split && !selection.recipe)) return;
    setBusy(true);
    try {
      await importSelectedTemplates(selection);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="starter-template-title"
        className="flex w-full max-w-xl flex-col gap-5 border border-zinc-800 bg-black p-5"
      >
        <div className="flex flex-col gap-1">
          <p id="starter-template-title" className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">
            Starter templates
          </p>
          <p className="text-sm text-zinc-400">Choose what to load. Both start selected.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {STARTER_TEMPLATE_CARDS.map((card) => {
            const checked = card.id === "split" ? selection.split : selection.recipe;
            return (
              <button
                key={card.id}
                type="button"
                aria-pressed={checked}
                onClick={() =>
                  setSelection((current) =>
                    card.id === "split"
                      ? { ...current, split: !current.split }
                      : { ...current, recipe: !current.recipe },
                  )
                }
                className="flex items-start gap-3 border border-zinc-800 bg-[#0A0A0A] p-4 text-left"
              >
                <AccentCheckbox checked={checked} />
                <span className="flex min-w-0 flex-col gap-2">
                  <span className="text-sm font-semibold tracking-[0.08em] text-zinc-100">{card.title}</span>
                  <span className="font-mono text-[11px] tracking-[0.12em] text-zinc-400 tabular-nums">
                    {card.detail}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-3">
          <button
            type="button"
            disabled={busy || (!selection.split && !selection.recipe)}
            onClick={() => void commit()}
            className="bg-accent px-4 py-3 font-mono text-[11px] tracking-[0.16em] text-black uppercase disabled:pointer-events-none disabled:opacity-40"
          >
            IMPORT SELECTED TEMPLATES
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="bg-transparent px-4 py-2 font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase hover:text-zinc-200"
          >
            START BLANK
          </button>
        </div>
      </div>
    </div>
  );
}

function AccentCheckbox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center border"
      style={{
        borderColor: brand.color.accent,
        backgroundColor: checked ? brand.color.accent : "transparent",
      }}
    >
      {checked ? (
        <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none">
          <path d="M2 6.2 4.6 9 10 3" stroke={brand.color.canvas} strokeWidth="1.5" />
        </svg>
      ) : null}
    </span>
  );
}
