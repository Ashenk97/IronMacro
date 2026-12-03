"use client";

import { useNextStep } from "nextstepjs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { readGuideParam, selectorsForMicroTour, WEB_MICRO_TOUR_PATH } from "@/lib/micro-tours";

/** Starts a guide requested with ?guide= once its targets are on the page, then drops the query. */
export function MicroTourListener() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { startNextStep } = useNextStep();
  const started = useRef<string | null>(null);
  const guide = readGuideParam(params.get("guide"));

  useEffect(() => {
    if (!guide || pathname !== WEB_MICRO_TOUR_PATH[guide] || started.current === guide) return;
    let cancelled = false;
    const selectors = selectorsForMicroTour(guide);

    void waitForSelectors(selectors, () => cancelled).then((ready) => {
      if (!ready || cancelled || started.current === guide) return;
      started.current = guide;
      startNextStep(guide);
      router.replace(pathname, { scroll: false });
    });

    return () => {
      cancelled = true;
    };
  }, [guide, pathname, router, startNextStep]);

  return null;
}

function waitForSelectors(selectors: readonly string[], isCancelled: () => boolean): Promise<boolean> {
  if (selectors.length === 0) return Promise.resolve(false);
  if (selectors.every((selector) => document.querySelector(selector))) return Promise.resolve(true);

  return new Promise((resolve) => {
    const done = (found: boolean) => {
      observer.disconnect();
      window.clearTimeout(timer);
      resolve(found);
    };
    const observer = new MutationObserver(() => {
      if (isCancelled()) done(false);
      else if (selectors.every((selector) => document.querySelector(selector))) done(true);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = window.setTimeout(() => done(false), 4000);
  });
}
