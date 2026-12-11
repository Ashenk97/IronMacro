"use client";

import { brand } from "@ironmacro/config";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-start justify-center gap-4 px-6 py-16">
      <p className="text-meta text-muted-foreground">{brand.name}</p>
      <h1 className="text-page-title">Something went wrong</h1>
      <p className="text-muted-foreground">{error.message || "An unexpected error stopped this page."}</p>
      <button
        type="button"
        onClick={reset}
        className="rounded-lg border border-border px-4 py-2 text-sm"
      >
        Try again
      </button>
    </main>
  );
}
