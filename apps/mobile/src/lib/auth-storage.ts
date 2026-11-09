import { Platform } from "react-native";

const CHUNK_SIZE = 1800;

/**
 * Native sessions live in the platform keystore, split so a Supabase session
 * fits under the SecureStore value limit. Expo web keeps the same key in
 * localStorage because SecureStore has no web implementation.
 */
export const authStorage = {
  getItem,
  setItem,
  removeItem,
};

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  }

  const store = await secureStore();
  const countRaw = await store.getItemAsync(countKey(key));
  if (!countRaw) return store.getItemAsync(key);

  const count = Number(countRaw);
  if (!Number.isInteger(count) || count < 1) return null;
  const parts: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const part = await store.getItemAsync(chunkKey(key, index));
    if (part == null) return null;
    parts.push(part);
  }
  return parts.join("");
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, value);
    return;
  }

  const store = await secureStore();
  const chunks = chunk(value, CHUNK_SIZE);
  const previous = Number(await store.getItemAsync(countKey(key)));
  await store.setItemAsync(countKey(key), String(chunks.length));
  for (let index = 0; index < chunks.length; index += 1) {
    const part = chunks[index];
    if (part != null) await store.setItemAsync(chunkKey(key, index), part);
  }
  if (Number.isInteger(previous)) {
    for (let index = chunks.length; index < previous; index += 1) {
      await deleteQuiet(store, chunkKey(key, index));
    }
  }
  await deleteQuiet(store, key);
}

async function removeItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(key);
    return;
  }

  const store = await secureStore();
  const previous = Number(await store.getItemAsync(countKey(key)));
  if (Number.isInteger(previous) && previous > 0) {
    for (let index = 0; index < previous; index += 1) {
      await deleteQuiet(store, chunkKey(key, index));
    }
  }
  await deleteQuiet(store, countKey(key));
  await deleteQuiet(store, key);
}

function chunk(value: string, size: number): string[] {
  const parts: string[] = [];
  for (let index = 0; index < value.length; index += size) {
    parts.push(value.slice(index, index + size));
  }
  return parts.length > 0 ? parts : [""];
}

function countKey(key: string): string {
  return `${key}.chunk-count`;
}

function chunkKey(key: string, index: number): string {
  return `${key}.${index}`;
}

async function secureStore() {
  const store = await import("expo-secure-store");
  return {
    getItemAsync: (key: string) =>
      store.getItemAsync(key, { keychainAccessible: store.AFTER_FIRST_UNLOCK }),
    setItemAsync: (key: string, value: string) =>
      store.setItemAsync(key, value, { keychainAccessible: store.AFTER_FIRST_UNLOCK }),
    deleteItemAsync: (key: string) => store.deleteItemAsync(key),
  };
}

async function deleteQuiet(
  store: { deleteItemAsync: (key: string) => Promise<void> },
  key: string,
): Promise<void> {
  try {
    await store.deleteItemAsync(key);
  } catch {
    // SecureStore rejects a delete when the key was never written.
  }
}
