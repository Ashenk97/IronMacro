"use client";

import { useEffect } from "react";

import { flushMutationQueue } from "@/lib/offline/replay";

export function OfflineSync() {
  useEffect(() => {
    const flush = () => {
      void flushMutationQueue();
    };
    flush();
    const onVisible = () => {
      if (document.visibilityState === "visible") flush();
    };
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
