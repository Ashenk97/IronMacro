import { brand, documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";
import Link from "next/link";

import { CustomExerciseCreator } from "@/components/custom-exercise-creator";
import { SetBlockLoggerLoader } from "@/components/set-block-logger-loader";
import { TourHelpButton } from "@/components/tour/tour-help-button";

export const metadata: Metadata = {
  title: documentTitle("Workout log"),
  description: "Bracket exercises into supersets and drop-sets, then log each set before the rest timer.",
};

export default function WorkoutPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
      <div className="flex gap-4">
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Home
        </Link>
        <Link href="/analytics" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Training volume
        </Link>
        <Link href="/search" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Search
        </Link>
        <Link href="/loader" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Barbell loader
        </Link>
      </div>
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
        <p className="text-meta text-muted-foreground">{brand.name}</p>
        <h1 className="text-page-title">Workout log</h1>
        <p id="superset-group" className="max-w-2xl text-muted-foreground">
          Drag exercises into one set block to bracket a superset. While that block is running, the
          inputs move from Exercise A to Exercise B. Rest stays off until every exercise in the round
          is logged. A drop-set stays on one exercise until you finish the drops.
        </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <TourHelpButton tourId="tour_superset_grouping" />
          <CustomExerciseCreator />
        </div>
      </header>
      <SetBlockLoggerLoader />
    </main>
  );
}
