import { authStorage } from "@/lib/auth-storage";

import { authStorageKey, parsePersistedSession, type PersistedAuthSession } from "./session-json.ts";

export type { PersistedAuthSession };
export { authStorageKey, parsePersistedSession, persistedSessionExpired } from "./session-json.ts";

export async function readPersistedAuthSession(): Promise<PersistedAuthSession | null> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  try {
    const raw = await authStorage.getItem(authStorageKey(url));
    return parsePersistedSession(raw);
  } catch {
    return null;
  }
}
