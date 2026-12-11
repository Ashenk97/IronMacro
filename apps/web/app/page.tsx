import { documentTitle } from "@ironmacro/config";
import { isSupabaseConfigured } from "@ironmacro/db";
import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ModuleErrorBoundary } from "@/components/module-error-boundary";
import { TutorialsGuides } from "@/components/tour/tutorials-guides";
import { PhysiqueMetricsCard } from "@/components/physique-metrics-card";
import { PressScale } from "@/components/press-scale";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: documentTitle("Dashboard"),
  description: "Daily macros, meal prep, and training in one view.",
};

export default function Home() {
  const supabaseReady = isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-12 px-6 py-16">
      <DashboardShell configured={supabaseReady} />

      <TutorialsGuides />

      <section className="flex flex-col gap-5">
        <ModuleErrorBoundary resetKey="physique">
          <PhysiqueMetricsCard />
        </ModuleErrorBoundary>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <QuickLink href="/macros" label="Daily macros" description="Full macro dashboard and meal checks." />
          <QuickLink href="/dashboard" label="Meal prep" description="Log meals and the full supplement stack." />
          <QuickLink href="/grocery" label="Smart grocery" description="Batch recipes into an aisle checklist." />
          <QuickLink href="/analytics" label="Training volume" description="12-week volume trend and muscle totals." />
          <QuickLink href="/workout" label="Workout log" description="Record sets. Resume unfinished sessions." />
          <QuickLink href="/loader" label="Barbell loader" description="Plate math for the bar you are loading." />
          <QuickLink href="/recipes" label="Recipes" description="Build a recipe from foods in the catalog." />
          <QuickLink href="/search" label="Catalog search" description="Find foods and exercises quickly." />
          <QuickLink href="/onboarding" label="Set your calories" description="Age, size, and goal become targets." />
        </div>
      </section>
    </main>
  );
}

function QuickLink({
  href,
  label,
  description,
}: {
  href: string;
  label: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="group relative block h-full rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span className="pointer-events-none absolute inset-y-8 left-0 z-10 w-1 rounded-full bg-transparent group-hover:bg-accent group-focus-visible:bg-accent" />
      <PressScale className="h-full">
        <Card className="h-full justify-between py-8">
          <CardHeader className="px-8">
            <CardTitle>{label}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
        </Card>
      </PressScale>
    </Link>
  );
}
