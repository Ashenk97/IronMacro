import { DEFAULT_MACRO_TARGETS, isSupabaseConfigured } from "@ironmacro/db";
import type { Metadata } from "next";
import Link from "next/link";

import { PressScale } from "@/components/press-scale";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Dashboard · IronMacro",
  description: "Daily macros, meal prep, and training in one view.",
};

export default function Home() {
  const supabaseReady = isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-12 px-6 py-16">
      <header className="flex max-w-xl flex-col gap-3">
        <p className="text-sm font-medium text-muted-foreground">IronMacro</p>
        <h1 className="text-4xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          {supabaseReady
            ? "Macros, meals, and training for today."
            : "Supabase is not configured yet. Add the project URL and publishable key to apps/web/.env.local."}
        </p>
      </header>

      <section className="grid grid-cols-1 gap-5 md:grid-cols-6 md:auto-rows-[minmax(11rem,auto)]">
        <BentoLink href="/macros" className="md:col-span-4 md:row-span-2" label="Daily macros">
          <CardHeader>
            <p className="text-sm font-medium text-muted-foreground">Daily macros</p>
            <CardTitle className="text-5xl font-semibold tracking-tight">
              {DEFAULT_MACRO_TARGETS.calories.toLocaleString("en-US")}
              <span className="ml-2 text-base font-normal text-muted-foreground">kcal</span>
            </CardTitle>
            <CardDescription>The default calorie target until you set your own.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-8">
            <MacroFigure label="Protein" value={DEFAULT_MACRO_TARGETS.protein} />
            <MacroFigure label="Carbs" value={DEFAULT_MACRO_TARGETS.carbs} />
            <MacroFigure label="Fat" value={DEFAULT_MACRO_TARGETS.fat} />
          </CardContent>
        </BentoLink>

        <BentoLink href="/dashboard" className="md:col-span-2" label="Meal prep">
          <CardHeader>
            <CardTitle>Meal prep</CardTitle>
            <CardDescription>Log meals and the supplement stack for the day.</CardDescription>
          </CardHeader>
        </BentoLink>

        <BentoLink href="/analytics" className="md:col-span-2" label="Training volume">
          <CardHeader>
            <CardTitle>Training volume</CardTitle>
            <CardDescription>Working sets by muscle across the week.</CardDescription>
          </CardHeader>
        </BentoLink>

        <BentoLink href="/workout" className="md:col-span-2" label="Workout log">
          <CardHeader>
            <CardTitle>Workout log</CardTitle>
            <CardDescription>Record sets. An unfinished session can be resumed.</CardDescription>
          </CardHeader>
        </BentoLink>

        <BentoLink href="/loader" className="md:col-span-2" label="Barbell loader">
          <CardHeader>
            <CardTitle>Barbell loader</CardTitle>
            <CardDescription>Plate math for the bar you are loading.</CardDescription>
          </CardHeader>
        </BentoLink>

        <BentoLink href="/recipes" className="md:col-span-2" label="Recipes">
          <CardHeader>
            <CardTitle>Recipes</CardTitle>
            <CardDescription>Build a recipe from foods in the catalog.</CardDescription>
          </CardHeader>
        </BentoLink>

        <BentoLink href="/search" className="md:col-span-3" label="Catalog search">
          <CardHeader>
            <CardTitle>Catalog search</CardTitle>
            <CardDescription>Find foods and exercises without leaving the day.</CardDescription>
          </CardHeader>
        </BentoLink>

        <BentoLink href="/onboarding" className="md:col-span-3" label="Set your calories">
          <CardHeader>
            <CardTitle>Set your calories</CardTitle>
            <CardDescription>Age, size, and goal become a calorie and macro target.</CardDescription>
          </CardHeader>
        </BentoLink>
      </section>
    </main>
  );
}

function BentoLink({
  href,
  className,
  label,
  children,
}: {
  href: string;
  className: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={`group relative block h-full rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-accent active:ring-2 active:ring-accent ${className}`}
    >
      <span className="pointer-events-none absolute inset-y-10 left-0 z-10 w-1 rounded-full bg-transparent group-hover:bg-accent group-focus-visible:bg-accent group-active:bg-accent" />
      <PressScale className="h-full">
        <Card className="h-full justify-between">{children}</Card>
      </PressScale>
    </Link>
  );
}

function MacroFigure({ label, value }: { label: string; value: number }) {
  return (
    <p className="flex flex-col gap-1">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold tracking-tight">
        {value}
        <span className="ml-1 text-sm font-normal text-muted-foreground">g</span>
      </span>
    </p>
  );
}
