import { openSqliteOutbox } from "./sqlite.ts";

export async function rememberProfilePreferences(userId: string, preferences: unknown): Promise<void> {
  const store = await openSqliteOutbox();
  await store.writeCache(preferenceKey(userId), JSON.stringify(preferences ?? {}));
}

export async function readProfilePreferences(userId: string): Promise<unknown> {
  const store = await openSqliteOutbox();
  const raw = await store.readCache(preferenceKey(userId));
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

function preferenceKey(userId: string): string {
  return `profile-preferences:${userId}`;
}
