import { documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";
import Link from "next/link";

import { RecipeBuilder } from "@/components/recipe-builder";

export const metadata: Metadata = {
  title: documentTitle("Recipe builder"),
  description: "Build a recipe from catalog foods and save the aggregated macros.",
};

export default function RecipesPage() {
  return (
    <>
      <div className="mx-auto flex w-full max-w-6xl gap-4 px-6 pt-6">
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Home
        </Link>
        <Link href="/dashboard" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Meal prep
        </Link>
        <Link href="/search" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Search
        </Link>
      </div>
      <RecipeBuilder />
    </>
  );
}
