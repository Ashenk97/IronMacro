import { documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";
import Link from "next/link";

import { CatalogSearch } from "@/components/catalog-search";

export const metadata: Metadata = {
  title: documentTitle("Search"),
  description: "Search exercises, raw ingredients, branded foods, and your recipes.",
};

export default function SearchPage() {
  return (
    <>
      <div className="mx-auto flex w-full max-w-6xl gap-4 px-6 pt-6">
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Home
        </Link>
        <Link href="/dashboard" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Meal prep
        </Link>
        <Link href="/analytics" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Training volume
        </Link>
        <Link href="/recipes" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Recipes
        </Link>
      </div>
      <CatalogSearch />
    </>
  );
}
