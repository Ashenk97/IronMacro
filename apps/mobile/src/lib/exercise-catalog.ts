import AsyncStorage from "@react-native-async-storage/async-storage";

import { supabase } from "@/lib/supabase";
import type { MasterExercise } from "@/lib/exercise-search";

const CACHE_KEY = "ironmacro.master-exercises";
const PAGE_SIZE = 1000;

type ExercisePage = {
  data: unknown[] | null;
  error: { message: string } | null;
};

type ExerciseQuery = {
  from(table: "master_exercises"): {
    select(columns: string): {
      order(column: string): {
        range(from: number, to: number): PromiseLike<ExercisePage>;
      };
    };
  };
};

export async function readCachedExercises(): Promise<MasterExercise[]> {
  const raw = await AsyncStorage.getItem(CACHE_KEY);
  if (!raw) return [];
  return parseCatalog(raw);
}

export async function syncExerciseCatalog(): Promise<MasterExercise[]> {
  if (!supabase) return readCachedExercises();

  const client = supabase as unknown as ExerciseQuery;
  const rows: MasterExercise[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await client
      .from("master_exercises")
      .select("id,slug,name,equipment,primary_muscles,default_rep_min,default_rep_max,gif_url")
      .order("name")
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(error.message);
    const page = (data ?? []).map(normalizeExercise).filter((row) => row !== null);
    rows.push(...page);
    if (!data || data.length < PAGE_SIZE) break;
  }

  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(rows));
  return rows;
}

function parseCatalog(raw: string): MasterExercise[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeExercise).filter((row) => row !== null);
  } catch {
    return [];
  }
}

function normalizeExercise(value: unknown): MasterExercise | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = Number(row.id);
  const name = typeof row.name === "string" ? row.name.trim() : "";
  const slug = typeof row.slug === "string" ? row.slug : "";
  if (!Number.isInteger(id) || !name || !slug) return null;

  return {
    id,
    slug,
    name,
    equipment: typeof row.equipment === "string" && row.equipment.trim() ? row.equipment : null,
    primary_muscles: Array.isArray(row.primary_muscles)
      ? row.primary_muscles.filter((muscle): muscle is string => typeof muscle === "string")
      : [],
    default_rep_min: numberOr(row.default_rep_min, 8),
    default_rep_max: numberOr(row.default_rep_max, 15),
    gifUrl: httpsUrl(row.gif_url) ?? httpsUrl(row.gifUrl),
  };
}

function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^https:\/\/\S+$/.test(trimmed) ? trimmed : null;
}

function numberOr(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
