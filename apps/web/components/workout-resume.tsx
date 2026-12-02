"use client";

import { resumeWorkoutMessage } from "@ironmacro/db";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { PressScale } from "@/components/press-scale";
import { useWorkoutCheckpoint } from "@/hooks/use-workout-checkpoint";
import { browserWorkoutStorage } from "@/lib/workout-checkpoint-storage";

export function WorkoutResume() {
  const router = useRouter();
  const { offer, resume, discard } = useWorkoutCheckpoint(browserWorkoutStorage);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!offer) return;
    const update = () => setNow(Date.now());
    update();
    if (!offer.session.rest.running) return;
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [offer]);

  if (!offer || now === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="resume-workout-title"
        className="w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-lg dark:border-zinc-900 dark:bg-zinc-950 dark:shadow-none"
      >
        <h2 id="resume-workout-title" className="text-xl font-semibold">
          Resume Workout
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{resumeWorkoutMessage(offer, now)}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <PressScale className="w-fit">
          <button
            type="button"
            onClick={() => {
              resume();
              router.push("/workout");
            }}
            className="rounded-lg bg-foreground px-4 py-2 text-sm text-background"
          >
            Resume workout
          </button>
          </PressScale>
          <button type="button" onClick={discard} className="rounded-lg border border-border px-4 py-2 text-sm">
            Discard
          </button>
        </div>
      </div>
    </div>
  );
}
