import { brand } from "@ironmacro/config";
import { CLEAN_SLATE_GUARANTEE, starterRemovalNames, useStarterTemplates } from "@ironmacro/db";
import BottomSheet, { BottomSheetBackdrop, type BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Typography } from "@/components/typography";
import { AppFonts } from "@/constants/typography";
import { Spacing } from "@/constants/theme";
import { successNotification } from "@/lib/haptics";
import { loadStarterRemovalNames, purgeSelectedStarters } from "@/lib/starter-import";

export function CleanSlateSheet() {
  const sheetRef = useRef<BottomSheet>(null);
  const open = useStarterTemplates((state) => state.cleanSlateOpen);
  const dismiss = useStarterTemplates((state) => state.dismissCleanSlate);
  const splitName = useStarterTemplates((state) => state.split?.name ?? null);
  const recipeName = useStarterTemplates((state) => state.batch?.name ?? null);
  const snapPoints = useMemo(() => ["68%"], []);
  const [names, setNames] = useState<string[]>(() =>
    starterRemovalNames({ templates: [], recipes: [] }, { splitName, recipeName }),
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      sheetRef.current?.snapToIndex(0);
      return;
    }
    sheetRef.current?.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadStarterRemovalNames().then((next) => {
      if (!cancelled) setNames(next);
    });
    return () => {
      cancelled = true;
    };
  }, [open, splitName, recipeName]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.72} pressBehavior="close" />
    ),
    [],
  );

  async function confirm() {
    if (busy) return;
    setBusy(true);
    successNotification();
    try {
      await purgeSelectedStarters();
    } finally {
      setBusy(false);
    }
  }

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
      onChange={(index) => {
        if (index === -1 && useStarterTemplates.getState().cleanSlateOpen) dismiss();
      }}
    >
      <View style={styles.body}>
        <Typography variant="label" themeColor="textSecondary">
          Clean slate
        </Typography>
        <ThemedText type="small" themeColor="textSecondary">
          These starter items will be removed.
        </ThemedText>
        {names.map((name) => (
          <Text key={name} style={styles.name}>
            {name}
          </Text>
        ))}
        <View style={styles.badge}>
          <Text style={styles.badgeLabel}>{CLEAN_SLATE_GUARANTEE}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clean slate"
          disabled={busy}
          onPress={() => void confirm()}
          style={[styles.confirm, busy ? styles.disabled : null]}
        >
          <Text style={styles.confirmLabel}>CLEAN SLATE</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={dismiss} style={styles.cancel}>
          <Text style={styles.cancelLabel}>CANCEL</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  layer: {
    shadowOpacity: 0,
    elevation: 0,
  },
  sheet: {
    backgroundColor: brand.color.surface,
    borderTopWidth: 1,
    borderTopColor: "#27272A",
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "#27272A",
  },
  handle: {
    backgroundColor: "#27272A",
    width: 36,
  },
  body: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
  },
  name: {
    color: "#F4F4F5",
    fontFamily: AppFonts.mono.medium,
    fontSize: 12,
    letterSpacing: 0.6,
    fontVariant: ["tabular-nums"],
  },
  badge: {
    borderWidth: 1,
    borderColor: "#27272A",
    backgroundColor: brand.color.surface,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  badgeLabel: {
    color: "#D4D4D8",
    fontFamily: AppFonts.mono.medium,
    fontSize: 10,
    letterSpacing: 1.1,
    lineHeight: 16,
    textTransform: "uppercase",
  },
  confirm: {
    borderWidth: 1,
    borderColor: "#27272A",
    paddingVertical: Spacing.three,
    alignItems: "center",
  },
  confirmLabel: {
    color: "#D4D4D8",
    fontFamily: AppFonts.mono.medium,
    fontSize: 11,
    letterSpacing: 1.4,
  },
  cancel: {
    alignItems: "center",
    paddingVertical: Spacing.two,
  },
  cancelLabel: {
    color: "#71717A",
    fontFamily: AppFonts.mono.medium,
    fontSize: 11,
    letterSpacing: 1.4,
  },
  disabled: {
    opacity: 0.4,
  },
});
