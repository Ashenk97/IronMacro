import {
  dailyMacros,
  DEFAULT_MACRO_TARGETS,
  formatMacro,
  isSupabaseConfigured,
  useSandbox,
  type MacroTargets,
} from "@ironmacro/db";
import { TourTarget } from "@wrack/react-native-tour-guide";
import { withScreenBoundary } from "@/components/screen-boundary";
import { ScreenHeading } from "@/components/tour/screen-heading";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StarterBatchGrid } from "@/components/starter-template-sheet";
import { EmptyStateCard, EmptyStateIllustration } from "@/components/empty-state";
import { MacroRings } from "@/components/macros/macro-rings";
import { MeasureRow } from "@/components/measure";
import { PhysiqueMetricsCard } from "@/components/physique/physique-metrics-card";
import { SwipeRow } from "@/components/swipe-row";
import { ThemedText } from "@/components/themed-text";
import { Typography, typographyStyles } from "@/components/typography";
import { BottomTabInset, elevatedSurface, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { loadConsumedMealIds, saveConsumedMealIds } from "@/lib/consumed-meals";
import { lightImpact } from "@/lib/haptics";
import { deleteMealLog, loadTodayMealLogs, type LoggedMeal } from "@/lib/meal-logs";
import { localDateISO, SUPPLEMENT_STACK } from "@/lib/nutrition";
import { macrosScrollRef } from "@/components/tour/mobile-core-tour";
import {
  loadSupplementTaken,
  subscribeSupplementDay,
  toggleSupplementTaken,
} from "@/lib/supplement-day";
import { refreshHomeWidgets } from "@/lib/widgets/refresh";

function MacrosScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [meals, setMeals] = useState<LoggedMeal[]>([]);
  const [consumed, setConsumed] = useState<Set<number>>(() => new Set());
  const [supplements, setSupplements] = useState<Set<string>>(() => new Set());
  const [targets, setTargets] = useState<MacroTargets>({ ...DEFAULT_MACRO_TARGETS });
  const [notice, setNotice] = useState<string | null>(null);
  const sandbox = useSandbox((state) => state.isSandboxMode);
  const [name, setName] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");

  useEffect(() => {
    let cancelled = false;
    void loadTodayMealLogs().then((result) => {
      if (cancelled) return;
      setMeals(result.meals);
      setNotice(result.notice);
    });
    return () => {
      cancelled = true;
    };
  }, [sandbox]);

  useEffect(() => {
    const day = localDateISO();
    let cancelled = false;
    void loadConsumedMealIds(day).then((ids) => {
      if (!cancelled) setConsumed(ids);
    });
    return () => {
      cancelled = true;
    };
  }, [sandbox]);

  useEffect(() => {
    const day = localDateISO();
    let cancelled = false;
    void loadSupplementTaken(day).then((taken) => {
      if (!cancelled) setSupplements(new Set(taken));
    });
    const unsubscribe = subscribeSupplementDay((changedDay, taken) => {
      if (changedDay === day) setSupplements(new Set(taken));
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [sandbox]);

  function toggle(id: number) {
    setConsumed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      void saveConsumedMealIds(localDateISO(), next).then(() => refreshHomeWidgets());
      return next;
    });
  }

  function removeMeal(meal: LoggedMeal) {
    lightImpact();
    setMeals((current) => current.filter((row) => row.id !== meal.id));
    if (!meal.saved || meal.id < 0) return;
    void deleteMealLog(meal.id).catch((error: unknown) => {
      setMeals((current) => (current.some((row) => row.id === meal.id) ? current : [...current, meal]));
      setNotice(error instanceof Error ? error.message : "Could not delete that meal.");
    });
  }

  function toggleSupplement(slug: string) {
    lightImpact();
    setSupplements((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
    void toggleSupplementTaken(slug).catch(() => {
      void loadSupplementTaken().then((taken) => setSupplements(new Set(taken)));
    });
  }

  function addMeal() {
    const trimmed = name.trim();
    const proteinG = numberOrZero(protein);
    const carbsG = numberOrZero(carbs);
    const fatG = numberOrZero(fat);
    if (!trimmed || proteinG + carbsG + fatG === 0) return;
    setMeals((current) => [
      ...current,
      {
        id: -Date.now(),
        name: trimmed,
        calories: proteinG * 4 + carbsG * 4 + fatG * 9,
        protein: proteinG,
        carbs: carbsG,
        fat: fatG,
        saved: false,
      },
    ]);
    setName("");
    setProtein("");
    setCarbs("");
    setFat("");
  }

  const summary = dailyMacros(meals, consumed, targets);
  const configured = isSupabaseConfigured(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

  return (
    <ScrollView
      ref={macrosScrollRef}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + BottomTabInset + Spacing.four },
      ]}
    >
      <ScreenHeading tours={["tour_batch_prep_reverse"]}>
        <Typography variant="title">Daily macros</Typography>
        <Typography variant="body" themeColor="textSecondary">
          Check a meal when you eat it. The rings count only the meals you check.
        </Typography>
      </ScreenHeading>
      <StarterBatchGrid />
      <TourTarget id="tour_batch_prep_reverse-jars" style={styles.tourTarget}>
        <ThemedText type="smallBold">Jar count</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          The multiplier turns one jar into the full batch.
        </ThemedText>
      </TourTarget>
      <TourTarget id="tour_batch_prep_reverse-total" style={styles.tourTarget}>
        <ThemedText type="smallBold">Batch total</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Edit the total when the pantry is short. One serving is rebuilt from that amount.
        </ThemedText>
      </TourTarget>
      <TourTarget id="tour_batch_prep_reverse-per-jar" style={styles.tourTarget}>
        <ThemedText type="smallBold">Per jar</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Each jar’s amount and macros follow the reversed total.
        </ThemedText>
      </TourTarget>
      <MacroRings summary={summary} />
      <PhysiqueMetricsCard />
      <View style={styles.targets}>
        <TargetField label="Calories" value={targets.calories} onChange={(calories) => setTargets({ ...targets, calories })} />
        <TargetField label="Protein" value={targets.protein} onChange={(protein) => setTargets({ ...targets, protein })} />
        <TargetField label="Carbs" value={targets.carbs} onChange={(carbs) => setTargets({ ...targets, carbs })} />
        <TargetField label="Fat" value={targets.fat} onChange={(fat) => setTargets({ ...targets, fat })} />
      </View>
      {notice ? (
        <ThemedText type="small" themeColor="textSecondary">
          {notice}
        </ThemedText>
      ) : null}
      {!configured ? (
        <ThemedText type="small" themeColor="textSecondary">
          Supabase is not configured, so today's meal logs cannot be loaded.
        </ThemedText>
      ) : null}
      {meals.length === 0 ? (
        <EmptyStateCard
          scene="empty-prep"
          headline="No meals logged"
          description="Name a meal to start today's log. You can fill macros in the form below."
          actionLabel="+ Add first meal"
          entryLabel="Meal"
          entryPlaceholder="Chicken breast"
          onSubmit={(value) => setName(value)}
          style={{ paddingVertical: Spacing.two }}
        />
      ) : null}
      {meals.map((meal) => {
        const checked = consumed.has(meal.id);
        return (
          <SwipeRow key={meal.id} onDelete={() => removeMeal(meal)}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            accessibilityLabel={`Consume ${meal.name}`}
            onPress={() => toggle(meal.id)}
            style={[styles.meal, elevatedSurface(theme), checked ? { borderColor: theme.text } : null]}
          >
            <ThemedText type="smallBold" compact>
              {checked ? "Eaten" : "Not eaten"} · {meal.name}
            </ThemedText>
            <MeasureRow
              compact
              size="sm"
              items={[
                { value: formatMacro(meal.calories), unit: "kcal" },
                { value: formatMacro(meal.protein), unit: "g protein" },
                { value: formatMacro(meal.carbs), unit: "g carbs" },
                { value: formatMacro(meal.fat), unit: "g fat" },
              ]}
            />
            {meal.saved ? null : (
              <Typography variant="label" themeColor="textSecondary" compact>
                On this page only
              </Typography>
            )}
          </Pressable>
          </SwipeRow>
        );
      })}
      <Typography variant="title">Daily supplements</Typography>
      {supplements.size === 0 ? (
        <EmptyStateIllustration scene="empty-supplements" style={{ maxWidth: 180, alignSelf: "center" }} />
      ) : null}
      <TourTarget id="supplement-checklist" style={styles.checklist}>
        {SUPPLEMENT_STACK.map((item) => {
          const checked = supplements.has(item.slug);
          return (
            <Pressable
              key={item.slug}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={item.name}
              onPress={() => toggleSupplement(item.slug)}
              style={[styles.meal, elevatedSurface(theme), checked ? { borderColor: theme.text } : null]}
            >
              <ThemedText type="smallBold" compact>
                {checked ? "Taken" : "Not taken"} · {item.name}
              </ThemedText>
            </Pressable>
          );
        })}
      </TourTarget>
      <TextInput
        accessibilityLabel="Meal name"
        value={name}
        onChangeText={setName}
        placeholder="Chicken breast"
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, typographyStyles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
      />
      <View style={styles.targets}>
        <MacroField label="Protein" value={protein} onChange={setProtein} />
        <MacroField label="Carbs" value={carbs} onChange={setCarbs} />
        <MacroField label="Fat" value={fat} onChange={setFat} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Add meal" onPress={addMeal} style={[styles.add, { borderColor: theme.text }]}>
        <ThemedText type="small">Add meal</ThemedText>
      </Pressable>
    </ScrollView>
  );
}

function TargetField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const theme = useTheme();
  return (
    <TextInput
      accessibilityLabel={`${label} target`}
      value={String(value)}
      onChangeText={(text) => onChange(numberOrZero(text))}
      keyboardType="decimal-pad"
      style={[styles.input, typographyStyles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
      maxFontSizeMultiplier={1.2}
    />
  );
}

function MacroField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const theme = useTheme();
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      placeholder={label}
      placeholderTextColor={theme.textSecondary}
      keyboardType="decimal-pad"
      style={[styles.input, typographyStyles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
      maxFontSizeMultiplier={1.2}
    />
  );
}

function numberOrZero(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

const styles = StyleSheet.create({
  page: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  targets: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  tourTarget: {
    borderRadius: Spacing.three,
    gap: Spacing.one,
  },
  checklist: {
    gap: Spacing.three,
    borderRadius: Spacing.three,
  },
  meal: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  input: {
    minWidth: 88,
    flexGrow: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  add: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});

export default withScreenBoundary(MacrosScreen);
