"use client";

import Link from "next/link";

import { Measure } from "@/components/measure";
import { PREP_SEARCHES } from "@/lib/batch-scale";

export function BatchPrepSummaryWidget() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <Measure value={PREP_SEARCHES.length} unit="starter foods" size="md" />
        <p className="text-sm text-muted-foreground">
          Scale pantry staples into jar totals from the meal-prep dashboard.
        </p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {PREP_SEARCHES.slice(0, 5).map((name) => (
          <li
            key={name}
            className="rounded border border-zinc-800 px-2 py-1 font-mono text-[10px] tracking-wide text-zinc-400 uppercase"
          >
            {name}
          </li>
        ))}
      </ul>
      <Link
        href="/dashboard"
        className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Open batch prep
      </Link>
    </div>
  );
}
