"use client";

import { isMicroTourId, WEB_CORE_TOUR } from "@ironmacro/db";
import { NextStep, NextStepProvider } from "nextstepjs";
import { Suspense, type ReactNode } from "react";

import { MicroTourListener } from "@/components/tour/micro-tour-listener";
import { TourCard } from "@/components/tour/tour-card";
import { markTourCompleted } from "@/lib/completed-tours";
import { offerStarterTemplatesIfEmpty } from "@/lib/starter-import";
import { CORE_DASHBOARD_TOUR, coreDashboardTour } from "@/lib/core-dashboard-tour";
import { webMicroTours } from "@/lib/micro-tours";

export function TourProvider({ children }: { children: ReactNode }) {
  return (
    <NextStepProvider>
      <NextStep
        steps={[coreDashboardTour, ...webMicroTours]}
        cardComponent={TourCard}
        shadowRgb="0, 0, 0"
        shadowOpacity="0.82"
        cardTransition={{ type: "spring", stiffness: 420, damping: 36, mass: 0.65 }}
        arrowStyle={{ color: "#000000" }}
        scrollToTop={false}
        disableConsoleLogs
        onComplete={finish}
        onSkip={(_step, tourName) => remember(tourName)}
      >
        <Suspense fallback={null}>
          <MicroTourListener />
        </Suspense>
        {children}
      </NextStep>
    </NextStepProvider>
  );
}

function remember(tourName: string | null) {
  if (tourName !== CORE_DASHBOARD_TOUR) return;
  void markTourCompleted(WEB_CORE_TOUR).finally(() => {
    void offerStarterTemplatesIfEmpty();
  });
}

function finish(tourName: string | null) {
  remember(tourName);
  if (isMicroTourId(tourName)) void markTourCompleted(tourName);
}
