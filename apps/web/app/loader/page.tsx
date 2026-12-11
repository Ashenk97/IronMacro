import { brand, documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";
import Link from "next/link";

import { BarbellLoader } from "@/components/barbell-loader-dynamic";
import { TourHelpButton } from "@/components/tour/tour-help-button";

export const metadata: Metadata = {
  title: documentTitle("Barbell loader"),
  description: "Turn a target weight into the plates that go on each side of the bar.",
};

export default function LoaderPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
      <div className="flex gap-4">
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Home
        </Link>
        <Link href="/workout" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Workout log
        </Link>
        <Link href="/analytics" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Training volume
        </Link>
      </div>
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
        <p className="text-meta text-muted-foreground">{brand.name}</p>
        <h1 className="text-page-title">Barbell loader</h1>
        <p className="max-w-2xl text-muted-foreground">
          Enter the weight you want on the bar. The largest plate that fits goes on first, against
          the collar, and the same plates go on both sleeves.
        </p>
        </div>
        <TourHelpButton tourId="tour_barbell_loader" />
      </header>
      <BarbellLoader />
    </main>
  );
}
