import type { Metadata } from "next";
import Link from "next/link";

import { SetBlockLoggerLoader } from "@/components/set-block-logger-loader";

export const metadata: Metadata = {
  title: "Workout log · IronMacro",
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
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium text-muted-foreground">IronMacro</p>
        <h1 className="text-3xl font-semibold tracking-tight">Workout log</h1>
        <p className="max-w-2xl text-muted-foreground">
          Drag exercises into one set block to bracket a superset. While that block is running, the
          inputs move from Exercise A to Exercise B. Rest stays off until every exercise in the round
          is logged. A drop-set stays on one exercise until you finish the drops.
        </p>
      </header>
      <SetBlockLoggerLoader />
    </main>
  );
}
