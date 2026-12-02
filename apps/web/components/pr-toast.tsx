"use client";

import { useEffect } from "react";

export function PrToast({
  message,
  onHide,
}: {
  message: string | null;
  onHide: () => void;
}) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onHide, 2200);
    return () => window.clearTimeout(timer);
  }, [message, onHide]);

  if (!message) return null;

  return (
    <div className="pointer-events-none fixed top-4 right-4 left-4 z-50 mx-auto max-w-sm animate-in fade-in-0 slide-in-from-top-4 duration-300">
      <div className="rounded-2xl border border-zinc-800 bg-black/80 px-4 py-3 shadow-none backdrop-blur-md">
        <p className="text-meta text-accent">Personal record</p>
        <p className="mt-1 font-mono text-sm tracking-wide text-foreground tabular-nums">{message}</p>
      </div>
    </div>
  );
}
