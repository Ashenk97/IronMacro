import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
  BottomSheetTextInput,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { EMPTY_CATALOG_FILTERS, performView, useSetBlocks } from "@ironmacro/db";
import { router } from "expo-router";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { FoodBarcodeFlow } from "@/components/search/food-barcode-flow";
import { Typography } from "@/components/typography";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { searchCatalog } from "@/lib/catalog-cache/service";
import type { CatalogHit } from "@/lib/catalog-cache/types";
import { lightImpact, selectionTick } from "@/lib/haptics";
import { addMealLog, getFoodById, searchFoods, type FoodChoice } from "@/lib/meal-logs";
import { localDateISO, SUPPLEMENT_STACK, type StackSlug } from "@/lib/nutrition";
import { toggleDailySupplements, toggleSupplementTaken } from "@/lib/supplement-day";

import { matchesQuery, NAV_ACTIONS, QUICK_ACTIONS } from "./registry";

export type QuickActionLauncherHandle = {
  open: () => void;
  close: () => void;
};

type Row =
  | { kind: "heading"; id: string; label: string }
  | { kind: "action"; id: string; label: string; hint?: string; onPress: () => void };

export const QuickActionLauncher = forwardRef<QuickActionLauncherHandle>(function QuickActionLauncher(
  _props,
  ref,
) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<BottomSheet>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CatalogHit[]>([]);
  const [foods, setFoods] = useState<FoodChoice[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);

  const snapPoints = useMemo(() => ["72%"], []);

  useImperativeHandle(
    ref,
    () => ({
      open: () => {
        setOpen(true);
        sheetRef.current?.expand();
      },
      close: () => {
        sheetRef.current?.close();
      },
    }),
    [],
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
      setHits([]);
      setFoods([]);
      setSearching(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setHits([]);
      setFoods([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      void Promise.all([
        searchCatalog(trimmed, "all", EMPTY_CATALOG_FILTERS).catch(() => [] as CatalogHit[]),
        searchFoods(trimmed).catch(() => [] as FoodChoice[]),
      ]).then(([catalog, foodHits]) => {
        if (cancelled) return;
        setHits(catalog.filter((hit) => hit.kind === "exercise" || hit.kind === "ingredient"));
        setFoods(foodHits);
        setSearching(false);
      });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  const dismiss = useCallback(() => {
    sheetRef.current?.close();
  }, []);

  const run = useCallback(
    (action: () => void | Promise<void>) => {
      if (busy) return;
      setBusy(true);
      selectionTick();
      void Promise.resolve(action())
        .catch(() => undefined)
        .finally(() => {
          setBusy(false);
          dismiss();
        });
    },
    [busy, dismiss],
  );

  function logWorkoutSet() {
    const store = useSetBlocks.getState();
    const session = store.session;
    const view = performView(session);
    if (view?.canCommit) store.commit();
    else if (!session.performingBlockId && session.blocks[0]) store.perform(session.blocks[0].id);
    router.push("/workout");
  }

  function startRestTimer() {
    const store = useSetBlocks.getState();
    if (store.session.rest.ready) store.startRest();
    router.push("/workout");
  }

  async function toggleStack() {
    await toggleDailySupplements();
    router.push("/macros");
  }

  async function toggleSupplement(slug: StackSlug) {
    await toggleSupplementTaken(slug);
  }

  async function logFood(food: FoodChoice) {
    try {
      await addMealLog({
        day: localDateISO(),
        mealSlot: "lunch",
        food,
        servings: 1,
      });
    } catch {
      // Still jump to macros so the user can finish logging.
    }
    router.push("/macros");
  }

  async function logIngredient(hit: CatalogHit) {
    const food = (await getFoodById(hit.id)) ?? {
      id: hit.id,
      name: hit.name,
      brand: null,
      servingSize: 1,
      servingUnit: "serving",
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
    };
    await logFood(food);
  }

  function addExercise(hit: CatalogHit) {
    useSetBlocks.getState().addExercise({ exerciseId: hit.id, name: hit.name });
    router.push("/workout");
  }

  const exerciseHits = hits.filter((hit) => hit.kind === "exercise").slice(0, 8);
  const ingredientHits = hits.filter((hit) => hit.kind === "ingredient").slice(0, 8);
  const foodHits = foods.slice(0, 8);

  const rows: Row[] = [];
  const quick = QUICK_ACTIONS.filter((item) => matchesQuery(`${item.label} ${item.keywords}`, query));
  if (quick.length > 0) {
    rows.push({ kind: "heading", id: "h-quick", label: "Quick Actions" });
    for (const item of quick) {
      rows.push({
        kind: "action",
        id: item.id,
        label: item.label,
        onPress: () =>
          run(() => {
            if (item.id === "log-workout-set") logWorkoutSet();
            else if (item.id === "start-rest") startRestTimer();
            else return toggleStack();
          }),
      });
    }
  }

  const nav = NAV_ACTIONS.filter((item) => matchesQuery(`${item.label} ${item.keywords}`, query));
  if (nav.length > 0) {
    rows.push({ kind: "heading", id: "h-nav", label: "Navigation" });
    for (const item of nav) {
      rows.push({
        kind: "action",
        id: item.id,
        label: item.label,
        onPress: () => run(() => router.push(item.href)),
      });
    }
  }

  const supplements = SUPPLEMENT_STACK.filter((item) =>
    matchesQuery(`supplement ${item.name} ${item.detail}`, query),
  );
  if (supplements.length > 0) {
    rows.push({ kind: "heading", id: "h-supps", label: "Supplements" });
    for (const item of supplements) {
      rows.push({
        kind: "action",
        id: `supp-${item.slug}`,
        label: item.name,
        hint: "check",
        onPress: () => run(() => toggleSupplement(item.slug)),
      });
    }
  }

  if (exerciseHits.length > 0) {
    rows.push({ kind: "heading", id: "h-ex", label: "Exercises" });
    for (const hit of exerciseHits) {
      rows.push({
        kind: "action",
        id: `ex-${hit.id}`,
        label: hit.name,
        hint: "add",
        onPress: () => run(() => addExercise(hit)),
      });
    }
  }

  if (foodHits.length > 0 || ingredientHits.length > 0) {
    rows.push({ kind: "heading", id: "h-food", label: "Foods" });
    if (foodHits.length > 0) {
      for (const food of foodHits) {
        rows.push({
          kind: "action",
          id: `food-${food.id}`,
          label: food.brand ? `${food.name} · ${food.brand}` : food.name,
          hint: "log",
          onPress: () => run(() => logFood(food)),
        });
      }
    } else {
      for (const hit of ingredientHits) {
        rows.push({
          kind: "action",
          id: `ing-${hit.id}`,
          label: hit.name,
          hint: "log",
          onPress: () => run(() => logIngredient(hit)),
        });
      }
    }
  }

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
    ),
    [],
  );

  return (
    <>
    <BottomSheet
      ref={sheetRef}
      index={-1}
      snapPoints={snapPoints}
      enablePanDownToClose
      enableDynamicSizing={false}
      backdropComponent={renderBackdrop}
      onChange={(index) => {
        setOpen(index >= 0);
        if (index < 0) setScanning(false);
      }}
      backgroundStyle={{ backgroundColor: "#000000", borderColor: "#27272A", borderWidth: 1 }}
      handleIndicatorStyle={{ backgroundColor: "#3F3F46", width: 42 }}
      style={styles.sheet}
    >
      <View style={[styles.header, { borderBottomColor: "#27272A" }]}>
        <Typography variant="label" themeColor="textSecondary" style={styles.title}>
          Quick Action Launcher
        </Typography>
        <BottomSheetTextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search actions, exercises, foods…"
          placeholderTextColor={theme.textSecondary}
          autoCorrect={false}
          autoCapitalize="none"
          style={[
            styles.input,
            {
              color: theme.text,
              borderColor: "#27272A",
              backgroundColor: "#000000",
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan a food barcode"
          onPress={() => {
            lightImpact();
            setScanning(true);
          }}
          style={styles.scan}
        >
          <Typography variant="label" style={styles.scanLabel}>
            Scan barcode
          </Typography>
        </Pressable>
      </View>

      <BottomSheetScrollView
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.four }]}
        keyboardShouldPersistTaps="handled"
      >
        {rows.length === 0 ? (
          <Typography variant="body" themeColor="textSecondary" style={styles.empty}>
            {searching || busy ? "Searching…" : "No results found."}
          </Typography>
        ) : (
          rows.map((row) =>
            row.kind === "heading" ? (
              <Typography key={row.id} variant="label" themeColor="textSecondary" style={styles.heading}>
                {row.label}
              </Typography>
            ) : (
              <ActionRow key={row.id} label={row.label} hint={row.hint} onPress={row.onPress} />
            ),
          )
        )}
      </BottomSheetScrollView>
    </BottomSheet>
    <FoodBarcodeFlow open={scanning} onClose={() => setScanning(false)} />
    </>
  );
});

function ActionRow({
  label,
  hint,
  onPress,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
}): ReactElement {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        lightImpact();
        onPress();
      }}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? "#0A0A0A" : "#000000",
          borderColor: "#27272A",
        },
      ]}
    >
      <Typography variant="body" style={{ color: theme.text, flex: 1 }}>
        {label}
      </Typography>
      {hint ? (
        <Typography variant="label" themeColor="textSecondary">
          {hint}
        </Typography>
      ) : (
        <SymbolView
          name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }}
          size={12}
          tintColor={theme.textSecondary}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: {
    shadowOpacity: 0,
    elevation: 0,
  },
  header: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
    gap: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    fontSize: 15,
  },
  scan: {
    alignSelf: "flex-start",
  },
  scanLabel: {
    color: "#FFFFFF",
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  list: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.one,
  },
  heading: {
    marginTop: Spacing.three,
    marginBottom: Spacing.one,
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  row: {
    minHeight: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  empty: {
    textAlign: "center",
    paddingVertical: Spacing.five,
  },
});
