"use client";

import { hasCompletedTour, WEB_CORE_TOUR } from "@ironmacro/db";
import { useNextStep } from "nextstepjs";
import { useEffect, useRef } from "react";

import { loadCompletedTours } from "@/lib/completed-tours";
import { CORE_DASHBOARD_TOUR, coreDashboardTour } from "@/lib/core-dashboard-tour";

const SELECTORS = coreDashboardTour.steps.flatMap((step) => (step.selector ? [step.selector] : []));

export function CoreDashboardTour() {
  const { startNextStep } = useNextStep();
  const started = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function launch() {
      const result = await loadCompletedTours();
      if (cancelled || started.current) return;
      if (!result.available || !result.signedIn || hasCompletedTour(result.completed, WEB_CORE_TOUR)) return;
      if (new URLSearchParams(window.location.search).has("guide")) return;
      const ready = await waitForSelectors(SELECTORS, () => cancelled);
      if (!ready || cancelled || started.current) return;
      started.current = true;
      startNextStep(CORE_DASHBOARD_TOUR);
    }

    void launch();
    return () => {
      cancelled = true;
    };
  }, [startNextStep]);

  return null;
}

function waitForSelectors(selectors: readonly string[], isCancelled: () => boolean): Promise<boolean> {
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
