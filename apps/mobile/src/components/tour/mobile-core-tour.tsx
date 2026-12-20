import { brand } from "@ironmacro/config";
import {
  emptySession,
  hasCompletedTour,
  MICRO_TOURS,
  MOBILE_CORE_TOUR,
  useSetBlocks,
  type MicroTourId,
} from "@ironmacro/db";
import { TourGuideOverlay, TourGuideProvider, useTourGuide, type TourStep } from "@wrack/react-native-tour-guide";
import { router, type Href } from "expo-router";
import { createContext, createRef, use, useEffect, useRef, type ComponentRef, type ReactNode } from "react";
import { ScrollView } from "react-native";

import { BottomTabInset } from "@/constants/theme";
import { AppFonts } from "@/constants/typography";
import { useAuth } from "@/lib/auth-context";
import { loadCompletedTours, markTourCompleted } from "@/lib/completed-tours";
import { offerStarterTemplatesIfEmpty } from "@/lib/starter-import";

/** Scroll view on the macros screen, so the supplement step can bring the checklist on screen. */
export const macrosScrollRef = createRef<ComponentRef<typeof ScrollView>>();

let seededBlockId: string | null = null;

function ensureTourExercise() {
  const store = useSetBlocks.getState();
  const session = store.session;
  if (session.performingBlockId) return;
  const first = session.blocks[0];
  if (first) {
    store.perform(first.id);
    return;
  }
  store.addExercise({ exerciseId: 0, name: "Barbell squat" });
  const next = useSetBlocks.getState().session;
  const added = next.blocks[next.blocks.length - 1];
  if (added) seededBlockId = added.id;
}

function releaseTourSeed() {
  if (!seededBlockId) return;
  const id = seededBlockId;
  seededBlockId = null;
  const session = useSetBlocks.getState().session;
  const block = session.blocks.find((item) => item.id === id);
  if (!block || block.rounds.length > 0 || block.openRound) return;
  const remaining = session.blocks.filter((item) => item.id !== id);
  if (remaining.length === 0) {
    useSetBlocks.setState({ session: emptySession() });
    return;
  }
  if (session.performingBlockId === id) useSetBlocks.getState().stop();
}

function openWorkoutPad() {
  router.navigate("/workout");
  ensureTourExercise();
}

function openMacros() {
  router.navigate("/macros");
}

function openSearch() {
  router.navigate("/search");
}

const mobileCoreSteps: TourStep[] = [
  {
    id: "numpad",
    targetId: "numpad",
    title: "Numpad",
    description: "Type weight and reps on the pad. The spotlight follows its top corners.",
    tooltipPosition: "top",
    before: openWorkoutPad,
    // React Native 0.88 removed InteractionManager, and the tour library calls it when this is true.
    waitForInteractions: false,
  },
  {
    id: "rest-timer",
    targetId: "rest-timer",
    title: "Rest timer",
    description: "Start the rest clock from this badge between sets.",
    tooltipPosition: "top",
    before: openWorkoutPad,
    waitForInteractions: false,
  },
  {
    id: "supplement-checklist",
    targetId: "supplement-checklist",
    title: "Supplements",
    description: "Check off the daily stack. The cutout uses the same corner radius as each row.",
    tooltipPosition: "top",
    before: openMacros,
    waitForInteractions: false,
    scrollToTarget: { scrollRef: macrosScrollRef, offset: 12 },
  },
  {
    id: "search-bar",
    targetId: "search-bar",
    title: "Search",
    description: "Find exercises and ingredients from this bar.",
    tooltipPosition: "bottom",
    before: openSearch,
    waitForInteractions: false,
  },
];

const mobileCoreConfig = {
  waitForInteractions: false,
  showStepCounter: true,
  nextButtonText: "Next",
  doneButtonText: "Next",
  extraInsets: { bottom: BottomTabInset },
  spotlightStyles: {
    overlayColor: "#000000",
    overlayOpacity: 0.88,
  },
  tooltipStyles: {
    backgroundColor: "#000000",
    borderRadius: 16,
    titleColor: "#E6E6E6",
    descriptionColor: "#A3A3A3",
    primaryButtonColor: brand.color.accent,
    buttonTextColor: "#FFFFFF",
    titleStyle: { fontFamily: AppFonts.sans.bold },
    containerStyle: {
      borderWidth: 1,
      borderColor: "#27272A",
    },
  },
  onTourEnd: (_completed: boolean) => {
    releaseTourSeed();
    void markTourCompleted(MOBILE_CORE_TOUR);
    void offerStarterTemplatesIfEmpty();
  },
};

const MICRO_HOST: Record<MicroTourId, Href> = {
  tour_batch_prep_reverse: "/macros",
  tour_superset_grouping: "/workout",
  tour_1rm_matrix: "/workout",
  tour_barbell_loader: "/workout",
};

function openHost(id: MicroTourId) {
  router.navigate(MICRO_HOST[id]);
}

function microSteps(id: MicroTourId): TourStep[] {
  const tour = MICRO_TOURS.find((item) => item.id === id);
  if (!tour) return [];
  return tour.steps.map((step) => ({
    id: `${id}-${step.key}`,
    targetId: `${id}-${step.key}`,
    title: step.title,
    description: step.body,
    tooltipPosition: "bottom" as const,
    before: () => openHost(id),
    waitForInteractions: false,
  }));
}

const MicroTourContext = createContext<(id: MicroTourId) => void>(() => undefined);

export function useMicroTour() {
  return use(MicroTourContext);
}

function MicroTourHost({ children }: { children: ReactNode }) {
  const { startTour } = useTourGuide();

  function launch(id: MicroTourId) {
    openHost(id);
    startTour(microSteps(id), {
      ...mobileCoreConfig,
      onTourEnd: (completed: boolean) => {
        if (completed) void markTourCompleted(id);
      },
    });
  }

  return <MicroTourContext.Provider value={launch}>{children}</MicroTourContext.Provider>;
}

function MobileCoreTourLauncher() {
  const { status } = useAuth();
  const { startTour, isActive } = useTourGuide();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || isActive || (status !== "signed-in" && status !== "local")) return;
    let cancelled = false;
    void loadCompletedTours().then((result) => {
      if (cancelled || started.current) return;
      if (!result.available || hasCompletedTour(result.completed, MOBILE_CORE_TOUR)) return;
      if (status === "signed-in" && !result.signedIn) return;
      started.current = true;
      startTour(mobileCoreSteps, mobileCoreConfig);
    });
    return () => {
      cancelled = true;
    };
  }, [status, isActive, startTour]);

  return null;
}

export function MobileTourRoot({ children }: { children: ReactNode }) {
  return (
    <TourGuideProvider>
      <MicroTourHost>
        {children}
        <MobileCoreTourLauncher />
      </MicroTourHost>
      <TourGuideOverlay />
    </TourGuideProvider>
  );
}
