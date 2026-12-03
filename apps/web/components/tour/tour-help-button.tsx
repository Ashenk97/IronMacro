"use client";

import { microTourById, type MicroTourId } from "@ironmacro/db";
import { useNextStep } from "nextstepjs";
import { useRouter } from "next/navigation";

import { WEB_MICRO_TOUR_PATH } from "@/lib/micro-tours";

export function useLaunchMicroTour() {
  const { startNextStep } = useNextStep();
  const router = useRouter();

  return (tourId: MicroTourId) => {
    const path = WEB_MICRO_TOUR_PATH[tourId];
    if (window.location.pathname !== path) {
      router.push(`${path}?guide=${encodeURIComponent(tourId)}`);
      return;
    }
    startNextStep(tourId);
  };
}

/** 18px hairline control. Opening a guide does not write profile or training data. */
export function TourHelpButton({ tourId }: { tourId: MicroTourId }) {
  const launch = useLaunchMicroTour();
  const tour = microTourById(tourId);

  return (
    <button
      type="button"
      aria-label={`Guide: ${tour.title}`}
      title={tour.title}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        launch(tourId);
      }}
      className="inline-flex size-[18px] shrink-0 items-center justify-center rounded-full border border-zinc-800 font-mono text-[11px] leading-none text-zinc-500 hover:text-white"
    >
      ?
    </button>
  );
}
