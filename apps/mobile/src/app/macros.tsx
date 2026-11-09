import {
  dailyMacros,
  DEFAULT_MACRO_TARGETS,
  formatMacro,
  isSupabaseConfigured,
  type MacroTargets,
} from "@ironmacro/db";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MacroRings } from "@/components/macros/macro-rings";
import { SwipeRow } from "@/components/swipe-row";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { lightImpact } from "@/lib/haptics";
import { deleteMealLog, loadTodayMealLogs, type LoggedMeal } from "@/lib/meal-logs";

const DAILY_SUPPLEMENTS = [
  { slug: "multivitamin", name: "Multivitamin" },
  { slug: "vitamin-d3", name: "Vitamin D3" },
  { slug: "magnesium", name: "Magnesium" },
  { slug: "fish-oil", name: "Fish oil" },
  { slug: "ashwagandha", name: "Ashwagandha" },
  { slug: "creatine", name: "Creatine" },
  { slug: "pre-workout", name: "Pre-workout" },
] as const;

export default function MacrosScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [meals, setMeals] = useState<LoggedMeal[]>([]);
  const [consumed, setConsumed] = useState<Set<number>>(() => new Set());
  const [supplements, setSupplements] = useState<Set<string>>(() => new Set());
  const [targets, setTargets] = useState<MacroTargets>({ ...DEFAULT_MACRO_TARGETS });
  const [notice, setNotice] = useState<string | null>(null);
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
  }, []);

  function toggle(id: number) {
    setConsumed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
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
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + Spacing.six }]}
    >
      <ThemedText type="subtitle">Daily macros</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Check a meal when you eat it. The rings count only the meals you check.
      </ThemedText>
      <MacroRings summary={summary} />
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
      {meals.map((meal) => {
        const checked = consumed.has(meal.id);
        return (
          <SwipeRow key={meal.id} onDelete={() => removeMeal(meal)}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            accessibilityLabel={`Consume ${meal.name}`}
            onPress={() => toggle(meal.id)}
            style={[styles.meal, { borderColor: checked ? theme.text : theme.backgroundElement, backgroundColor: theme.backgroundElement }]}
          >
            <ThemedText type="smallBold">{checked ? "Eaten" : "Not eaten"} · {meal.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {formatMacro(meal.calories)} kcal · {formatMacro(meal.protein)} g protein · {formatMacro(meal.carbs)} g carbs · {formatMacro(meal.fat)} g fat
              {meal.saved ? "" : " · on this page only"}
            </ThemedText>
          </Pressable>
          </SwipeRow>
        );
      })}
      <ThemedText type="subtitle">Daily supplements</ThemedText>
      {DAILY_SUPPLEMENTS.map((item) => {
        const checked = supplements.has(item.slug);
        return (
          <Pressable
            key={item.slug}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            accessibilityLabel={item.name}
            onPress={() => toggleSupplement(item.slug)}
            style={[styles.meal, { borderColor: checked ? theme.text : theme.backgroundElement, backgroundColor: theme.backgroundElement }]}
          >
            <ThemedText type="smallBold">{checked ? "Taken" : "Not taken"} · {item.name}</ThemedText>
          </Pressable>
        );
      })}
      <TextInput
        accessibilityLabel="Meal name"
        value={name}
        onChangeText={setName}
        placeholder="Chicken breast"
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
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
      style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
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
      style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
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
