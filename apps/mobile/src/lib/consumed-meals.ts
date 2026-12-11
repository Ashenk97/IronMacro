import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY_PREFIX = "ironmacro:consumed-meals:";

function storageKey(day: string): string {
  return `${KEY_PREFIX}${day}`;
}

export async function loadConsumedMealIds(day: string): Promise<Set<number>> {
  const raw = await AsyncStorage.getItem(storageKey(day));
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is number => typeof id === "number" && Number.isInteger(id)));
  } catch {
    return new Set();
  }
}

export async function saveConsumedMealIds(day: string, ids: ReadonlySet<number>): Promise<void> {
  await AsyncStorage.setItem(storageKey(day), JSON.stringify([...ids]));
}
