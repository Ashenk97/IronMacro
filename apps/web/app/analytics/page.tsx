import { documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";
import Link from "next/link";

import { AnalyticsDashboard } from "@/components/analytics-dashboard";

export const metadata: Metadata = {
  title: documentTitle("Training volume"),
  description: "12-week training volume by muscle group, a 7-day muscle heatmap, and a rolling average for progressive overload.",
};

export default function AnalyticsPage() {
  return (
    <>
      <div className="mx-auto flex w-full max-w-6xl gap-4 px-6 pt-6">
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Home
        </Link>
        <Link href="/dashboard" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Meal prep
        </Link>
        <Link href="/recipes" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Recipes
        </Link>
        <Link href="/search" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Search
        </Link>
        <Link href="/workout" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Workout
        </Link>
      </div>
      <AnalyticsDashboard />
    </>
  );
}
