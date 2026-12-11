import BottomSheet, { BottomSheetBackdrop, type BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import { performView, useSetBlocks } from "@ironmacro/db";
import { brand } from "@ironmacro/config";
import { router } from "expo-router";
import { createContext, forwardRef, useCallback, useContext, useImperativeHandle, useMemo, useRef, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Typography } from "@/components/typography";
import { macrosScrollRef } from "@/components/tour/mobile-core-tour";
import { Spacing } from "@/constants/theme";
import { mediumImpact, selectionTick } from "@/lib/haptics";

import { QUICK_LOG_ACTIONS, type QuickLogActionId } from "./root-nav";

export type QuickLogSheetHandle = {
  open: () => void;
};

const QuickLogContext = createContext<{ open: () => void }>({
  open: () => undefined,
});

export function useQuickLog(): { open: () => void } {
  return useContext(QuickLogContext);
}

export function QuickLogProvider({ children }: { children: ReactNode }) {
  const sheetRef = useRef<QuickLogSheetHandle>(null);
  const open = useCallback(() => {
    mediumImpact();
    sheetRef.current?.open();
  }, []);

  return (
    <QuickLogContext.Provider value={{ open }}>
      {children}
      <QuickLogSheet ref={sheetRef} />
    </QuickLogContext.Provider>
  );
}

export const QuickLogSheet = forwardRef<QuickLogSheetHandle>(function QuickLogSheet(_props, ref) {
  const sheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ["42%"], []);

  useImperativeHandle(ref, () => ({
    open: () => {
      sheetRef.current?.snapToIndex(0);
    },
  }));

  const dismiss = useCallback(() => {
    sheetRef.current?.close();
  }, []);

  const run = useCallback(
    (id: QuickLogActionId) => {
      selectionTick();
      dismiss();
      if (id === "log-set") logSet();
      else if (id === "log-meal") router.push("/macros");
      else if (id === "check-supplements") openSupplements();
      else startRestTimer();
    },
    [dismiss],
  );

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
    ),
    [],
  );

  return (
    <BottomSheet
      ref={sheetRef}
      index={-1}
      snapPoints={snapPoints}
      enablePanDownToClose
      enableDynamicSizing={false}
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}
      style={styles.layer}
    >
      <View style={styles.header}>
        <Typography variant="label" themeColor="textSecondary">
          Quick log
        </Typography>
      </View>
      {QUICK_LOG_ACTIONS.map((action) => (
        <Pressable
          key={action.id}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={() => run(action.id)}
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        >
          <Typography variant="body">{action.label}</Typography>
        </Pressable>
      ))}
    </BottomSheet>
  );
});

function logSet() {
  const store = useSetBlocks.getState();
  const session = store.session;
  const view = performView(session);
  if (view?.canCommit) store.commit();
  else if (!session.performingBlockId && session.blocks[0]) store.perform(session.blocks[0].id);
  router.push("/workout");
}

function openSupplements() {
  router.push("/macros");
  setTimeout(() => {
    macrosScrollRef.current?.scrollToEnd({ animated: true });
  }, 350);
}

function startRestTimer() {
  const store = useSetBlocks.getState();
  if (store.session.rest.ready) store.startRest();
  router.push("/workout");
}

const styles = StyleSheet.create({
  layer: {
    zIndex: 80,
  },
  sheet: {
    backgroundColor: brand.color.canvas,
    borderTopWidth: 1,
    borderColor: brand.color.hairlineStrong,
  },
  handle: {
    backgroundColor: "#3F3F46",
    width: 42,
  },
  header: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
    borderBottomWidth: 1,
    borderBottomColor: brand.color.hairline,
  },
  row: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderBottomWidth: 1,
    borderBottomColor: brand.color.hairline,
  },
  rowPressed: {
    backgroundColor: brand.color.surface,
  },
});
