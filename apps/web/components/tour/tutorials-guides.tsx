"use client";

import { hasCompletedTour, MICRO_TOURS, type MicroTourId } from "@ironmacro/db";
import { useEffect, useState } from "react";

import { useLaunchMicroTour } from "@/components/tour/tour-help-button";
import { loadCompletedTours, resetMicroTours, subscribeCompletedTours } from "@/lib/completed-tours";

export function TutorialsGuides() {
  const launch = useLaunchMicroTour();
  const [completed, setCompleted] = useState<string[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [available, setAvailable] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const result = await loadCompletedTours();
      if (cancelled) return;
      setSignedIn(result.signedIn);
      setAvailable(result.available);
      setCompleted(result.completed);
    }
    void refresh();
    const unsubscribe = subscribeCompletedTours(() => void refresh());
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  async function resetAll() {
    setResetting(true);
    try {
      await resetMicroTours();
    } finally {
      setResetting(false);
    }
  }

  const anyComplete = MICRO_TOURS.some((tour) => hasCompletedTour(completed, tour.id));

  return (
    <section id="tutorials" className="flex flex-col gap-4 border border-zinc-900 bg-black p-6">
      <div className="flex flex-col gap-1">
        <p className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">Tutorials & guides</p>
        <p className="text-sm text-zinc-400">
          {signedIn && available
            ? "Replay any guide. Reset clears these four only."
            : signedIn
              ? "Completion can’t be read from this profile yet."
              : "Sign in to keep completion on your profile. Replay still opens the guide."}
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {MICRO_TOURS.map((tour) => (
          <GuideRow
            key={tour.id}
            id={tour.id}
            title={tour.title}
            summary={tour.summary}
            done={available && hasCompletedTour(completed, tour.id)}
            onReplay={() => launch(tour.id)}
          />
        ))}
      </ul>
      <button
        type="button"
        disabled={!signedIn || !available || !anyComplete || resetting}
        onClick={() => void resetAll()}
        className="self-start font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase hover:text-white disabled:pointer-events-none disabled:opacity-40"
      >
        Reset all tutorials
      </button>
    </section>
  );
}

function GuideRow({
  title,
  summary,
  done,
  onReplay,
}: {
  id: MicroTourId;
  title: string;
  summary: string;
  done: boolean;
  onReplay: () => void;
}) {
  return (
    <li className="flex items-start justify-between gap-4 border-t border-zinc-900 pt-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-zinc-100">{title}</p>
        <p className="mt-1 text-sm text-zinc-500">{summary}</p>
        <p className="mt-2 font-mono text-[10px] tracking-[0.16em] text-zinc-500 uppercase">
          {done ? "Completed" : "Not completed"}
        </p>
      </div>
      <button
        type="button"
        onClick={onReplay}
        className="shrink-0 rounded-full border border-zinc-800 px-3 py-1 font-mono text-[10px] tracking-[0.14em] text-zinc-300 uppercase hover:text-white"
      >
        Replay
      </button>
    </li>
  );
}
