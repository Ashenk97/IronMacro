export type SyncStatus = "idle" | "offline" | "signed_out" | "not_configured" | "synced" | "error";

export function deviceIsOnline(state: {
  isConnected?: boolean;
  isInternetReachable?: boolean;
} | null): boolean {
  if (!state) return true;
  if (state.isConnected === false) return false;
  if (state.isInternetReachable === false) return false;
  return true;
}

export function connectionWasRestored(previous: boolean | null, online: boolean): boolean {
  return previous === false && online;
}

export function workoutSyncLabel(input: {
  sets: number;
  unsyncedSets: number;
  errors: number;
  status: SyncStatus;
}): string | null {
  if (input.sets === 0 && input.unsyncedSets === 0 && input.errors === 0) return null;
  if (input.errors > 0) {
    return input.errors === 1
      ? "Saved on this device. 1 set could not sync."
      : `Saved on this device. ${input.errors} sets could not sync.`;
  }
  if (input.unsyncedSets > 0 && input.status === "not_configured") {
    return "Saved on this device. Supabase is not configured, so these sets stay here.";
  }
  if (input.unsyncedSets > 0 && input.status === "signed_out") {
    const noun = input.unsyncedSets === 1 ? "this set" : "these sets";
    return `Saved on this device. Sign in to sync ${noun}.`;
  }
  if (input.unsyncedSets > 0 && input.status === "offline") {
    return input.unsyncedSets === 1
      ? "Saved on this device. 1 set will sync when you're back online."
      : `Saved on this device. ${input.unsyncedSets} sets will sync when you're back online.`;
  }
  if (input.unsyncedSets > 0) return "Saved on this device.";
  return input.sets > 0 ? "Synced" : null;
}
