import { documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";
import Link from "next/link";

import { NutritionDashboard } from "@/components/nutrition-dashboard";

export const metadata: Metadata = {
  title: documentTitle("Meal prep"),
  description: "Daily meal prep and supplement stack checklist.",
};

export default function DashboardPage() {
  return (
    <>
      <div className="mx-auto flex w-full max-w-6xl gap-4 px-6 pt-6">
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Home
        </Link>
        <Link href="/analytics" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Training volume
        </Link>
        <Link href="/recipes" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Recipes
        </Link>
        <Link href="/search" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Search
        </Link>
      </div>
      <NutritionDashboard />
    </>
  );
}
