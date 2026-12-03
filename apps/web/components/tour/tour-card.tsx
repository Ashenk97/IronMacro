"use client";

import type { CardComponentProps } from "nextstepjs";

export function TourCard({ step, currentStep, totalSteps, nextStep, arrow }: CardComponentProps) {
  const index = String(currentStep + 1).padStart(2, "0");
  const total = String(totalSteps).padStart(2, "0");

  return (
    <div className="relative w-[320px] max-w-[calc(100vw-2rem)] border border-zinc-800 bg-[#000000] p-5 text-zinc-200">
      <p className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 tabular-nums">
        {index} / {total}
      </p>
      <h2 className="mt-3 font-sans text-xl font-bold tracking-tight text-zinc-50">{step.title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">{step.content}</p>
      <button
        type="button"
        onClick={nextStep}
        className="mt-5 h-9 w-full bg-accent font-mono text-[11px] tracking-[0.18em] text-white uppercase"
      >
        Next
      </button>
      {arrow}
    </div>
  );
}
