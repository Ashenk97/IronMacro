import { brand, documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";
import Link from "next/link";

import { DailyMacroDashboard } from "@/components/daily-macro-dashboard";

export const metadata: Metadata = {
  title: documentTitle("Daily macros"),
  description: "Protein, carb, and fat rings for the meals you consume today.",
};

export default function MacrosPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
      <div className="flex gap-4">
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Home
        </Link>
        <Link href="/dashboard" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Meal prep
        </Link>
        <Link href="/analytics" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Training volume
        </Link>
      </div>
      <header className="flex flex-col gap-2">
        <p className="text-meta text-muted-foreground">{brand.name}</p>
        <h1 className="text-page-title">Daily macros</h1>
        <p className="max-w-2xl text-muted-foreground">
          Three rings track protein, carbs, and fat. The number in the center is calories. They move
          when you check off a meal from today.
        </p>
      </header>
      <DailyMacroDashboard />
    </main>
  );
}
