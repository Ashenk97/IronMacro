import { brand } from "@ironmacro/config";
import {
  STARTER_TEMPLATE_CARDS,
  useStarterTemplates,
  type StarterSelection,
} from "@ironmacro/db";
import BottomSheet, { BottomSheetBackdrop, type BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Typography } from "@/components/typography";
import { AppFonts } from "@/constants/typography";
import { Spacing } from "@/constants/theme";
import { flushStarterQueue, importSelectedTemplates, restoreStarterTemplates } from "@/lib/starter-import";

export function StarterTemplateSheet() {
  const sheetRef = useRef<BottomSheet>(null);
  const open = useStarterTemplates((state) => state.offerOpen);
  const toast = useStarterTemplates((state) => state.toast);
  const dismiss = useStarterTemplates((state) => state.dismissOffer);
  const clearToast = useStarterTemplates((state) => state.clearToast);
  const snapPoints = useMemo(() => ["78%"], []);
  const [selection, setSelection] = useState<StarterSelection>({ split: true, recipe: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void restoreStarterTemplates().then(() => flushStarterQueue());
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void flushStarterQueue();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (open) {
      setSelection({ split: true, recipe: true });
      sheetRef.current?.snapToIndex(0);
      return;
    }
    sheetRef.current?.close();
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(clearToast, 2200);
    return () => clearTimeout(timer);
  }, [toast, clearToast]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.72} pressBehavior="close" />
    ),
    [],
  );

  async function commit() {
    if (busy || (!selection.split && !selection.recipe)) return;
    setBusy(true);
    try {
      await importSelectedTemplates(selection);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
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
          if (index === -1 && useStarterTemplates.getState().offerOpen) dismiss();
        }}
      >
        <View style={styles.body}>
          <Typography variant="label" themeColor="textSecondary">
            Starter templates
          </Typography>
          <ThemedText type="small" themeColor="textSecondary">
            Choose what to load. Both start selected.
          </ThemedText>
          {STARTER_TEMPLATE_CARDS.map((card) => {
            const checked = card.id === "split" ? selection.split : selection.recipe;
            return (
              <Pressable
                key={card.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() =>
                  setSelection((current) =>
                    card.id === "split" ? { ...current, split: !current.split } : { ...current, recipe: !current.recipe },
                  )
                }
                style={styles.card}
              >
                <AccentCheckbox checked={checked} />
                <View style={styles.copy}>
                  <ThemedText type="smallBold">{card.title}</ThemedText>
                  <Text style={styles.detail}>{card.detail}</Text>
                </View>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Import selected templates"
            disabled={busy || (!selection.split && !selection.recipe)}
            onPress={() => void commit()}
            style={[styles.import, (busy || (!selection.split && !selection.recipe)) && styles.disabled]}
          >
            <Text style={styles.importLabel}>IMPORT SELECTED TEMPLATES</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Start blank" onPress={dismiss} style={styles.blank}>
            <Text style={styles.blankLabel}>START BLANK</Text>
          </Pressable>
        </View>
      </BottomSheet>
      {toast ? (
        <View pointerEvents="none" style={styles.toast}>
          <Text style={styles.toastLabel}>{toast}</Text>
        </View>
      ) : null}
    </>
  );
}

export function StarterBatchGrid() {
  const batch = useStarterTemplates((state) => state.batch);
  if (!batch) return null;
  return (
    <View style={styles.grid}>
      <Text style={styles.detail}>5 JARS · OVERNIGHT OATS · PER-JAR MACROS</Text>
      {batch.lines.map((line) => (
        <View key={line.id} style={styles.gridRow}>
          <ThemedText type="small">{line.name}</ThemedText>
          <Text style={styles.detail}>
            {line.amount} {line.unit}
          </Text>
        </View>
      ))}
      <Text style={styles.detail}>
        {batch.perJar.calories} KCAL · {batch.perJar.protein} P · {batch.perJar.carbs} C · {batch.perJar.fat} F
      </Text>
    </View>
  );
}

function AccentCheckbox({ checked }: { checked: boolean }) {
  return (
    <View style={[styles.box, checked ? styles.boxOn : null]}>
      {checked ? <Text style={styles.mark}>✓</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    shadowOpacity: 0,
    elevation: 0,
  },
  sheet: {
    backgroundColor: brand.color.canvas,
    borderTopWidth: 1,
    borderTopColor: "#27272A",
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
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.three,
    borderWidth: 1,
    borderColor: "#27272A",
    backgroundColor: brand.color.surface,
    padding: Spacing.three,
  },
  copy: {
    flex: 1,
    gap: Spacing.one,
  },
  detail: {
    color: "#A3A3A3",
    fontFamily: AppFonts.mono.medium,
    fontSize: 11,
    letterSpacing: 1.1,
    fontVariant: ["tabular-nums"],
  },
  box: {
    width: 16,
    height: 16,
    marginTop: 2,
    borderWidth: 1,
    borderColor: brand.color.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  boxOn: {
    backgroundColor: brand.color.accent,
  },
  mark: {
    color: brand.color.canvas,
    fontSize: 11,
    lineHeight: 14,
  },
  import: {
    backgroundColor: brand.color.accent,
    paddingVertical: Spacing.three,
    alignItems: "center",
  },
  importLabel: {
    color: brand.color.canvas,
    fontFamily: AppFonts.mono.medium,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  blank: {
    alignItems: "center",
    paddingVertical: Spacing.two,
  },
  blankLabel: {
    color: "#A3A3A3",
    fontFamily: AppFonts.mono.medium,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  disabled: {
    opacity: 0.4,
  },
  toast: {
    position: "absolute",
    top: 48,
    left: Spacing.four,
    right: Spacing.four,
    borderWidth: 1,
    borderColor: "#27272A",
    backgroundColor: brand.color.canvas,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  toastLabel: {
    color: "#E6E6E6",
    fontFamily: AppFonts.mono.medium,
    fontSize: 11,
    letterSpacing: 1.4,
  },
  grid: {
    gap: Spacing.two,
    borderWidth: 1,
    borderColor: "#27272A",
    backgroundColor: brand.color.surface,
    padding: Spacing.three,
  },
  gridRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.three,
  },
});
