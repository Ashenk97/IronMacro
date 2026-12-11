import { brand, documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: documentTitle("Offline"),
};

export default function OfflinePage() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 bg-black px-6 py-16 text-zinc-100">
      <p className="text-meta text-muted-foreground">{brand.name}</p>
      <h1 className="text-page-title">Offline</h1>
      <p className="text-zinc-400">
        This window stays installed. Batch prep, the supplement checklist, and the workout logger keep
        working from this device and sync when the connection returns.
      </p>
    </main>
  );
}
