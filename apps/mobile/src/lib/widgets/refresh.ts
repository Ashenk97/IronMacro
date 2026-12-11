import { DEFAULT_MACRO_TARGETS, isSupabaseConfigured, practiceActorId, readMacroTargets } from "@ironmacro/db";
import { Platform } from "react-native";

import { loadConsumedMealIds } from "@/lib/consumed-meals";
import { loadTodayMealLogs } from "@/lib/meal-logs";
import { localDateISO, SUPPLEMENT_STACK } from "@/lib/nutrition";
import { readProfilePreferences } from "@/lib/session-recovery/preferences";
import { loadSupplementTaken } from "@/lib/supplement-day";
import { supabase } from "@/lib/supabase";
import { countTaken, nextScheduledSplit, remainingMacros } from "@/lib/widgets/snapshot";

const FIGURE_KEY = "ironmacro:widget-macros";

export async function refreshHomeWidgets(): Promise<void> {
  if (Platform.OS === "web") return;
  const day = localDateISO();
  const [figures, taken] = await Promise.all([loadMacroFigures(day), loadSupplementTaken(day)]);
  const split = nextScheduledSplit();
  const status = `${countTaken([...taken], SUPPLEMENT_STACK.map((item) => item.slug))}/${SUPPLEMENT_STACK.length}`;
  try {
    const [macros, stack] = await Promise.all([
      import("@/widgets/MacrosWidget"),
      import("@/widgets/StackWidget"),
    ]);
    macros.default.updateSnapshot(figures);
    stack.default.updateSnapshot({ status, split: split.label, week: split.weekLabel });
  } catch {
    // Expo Go has no widget extension. A dev build registers it.
  }
}

async function loadMacroFigures(day: string): Promise<{ protein: string; calories: string }> {
  const meals = await loadTodayMealLogs();
  const offline = meals.notice?.toLowerCase().includes("offline") === true;
  if (offline) {
    const cached = await readCachedFigures();
    if (cached) return cached;
  }
  const figures = remainingMacros(meals.meals, await loadConsumedMealIds(day), await loadTargets());
  if (!offline) await writeCachedFigures(figures);
  return figures;
}

async function loadTargets(): Promise<{ calories: number; protein: number }> {
  const fallback = { calories: DEFAULT_MACRO_TARGETS.calories, protein: DEFAULT_MACRO_TARGETS.protein };
  if (
    !supabase ||
    !isSupabaseConfigured(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  ) {
    return fallback;
  }
  try {
    const { data } = await supabase.auth.getSession();
    const userId = practiceActorId(data.session?.user.id ?? null);
    if (!userId) return fallback;
    let preferences = await readProfilePreferences(userId);
    if (preferences == null) {
      const row = await supabase.from("profiles").select("preferences").eq("id", userId).maybeSingle();
      preferences = row.data?.preferences;
    }
    return readMacroTargets(preferences);
  } catch {
    return fallback;
  }
}

async function readCachedFigures(): Promise<{ protein: string; calories: string } | null> {
  const { default: AsyncStorage } = await import("@react-native-async-storage/async-storage");
  const raw = await AsyncStorage.getItem(FIGURE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { protein?: unknown; calories?: unknown };
    if (typeof parsed.protein !== "string" || typeof parsed.calories !== "string") return null;
    return { protein: parsed.protein, calories: parsed.calories };
  } catch {
    return null;
  }
}

async function writeCachedFigures(figures: { protein: string; calories: string }): Promise<void> {
  const { default: AsyncStorage } = await import("@react-native-async-storage/async-storage");
  await AsyncStorage.setItem(FIGURE_KEY, JSON.stringify(figures));
}
