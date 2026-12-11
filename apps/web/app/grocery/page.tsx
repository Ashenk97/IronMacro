import { documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";
import Link from "next/link";

import { SmartGroceryAggregator } from "@/components/smart-grocery-aggregator";

export const metadata: Metadata = {
  title: documentTitle("Grocery"),
  description: "Normalize recipe batches into a realtime aisle shopping checklist.",
};

export default function GroceryPage() {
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
      </div>
      <SmartGroceryAggregator />
    </>
  );
}
