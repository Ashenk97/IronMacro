import { create } from "zustand";

import { adoptSandboxProfile, clearSandboxMemory, resetSandboxMemory, SANDBOX_PROFILE_ID } from "./sandbox-memory.ts";

export { SANDBOX_PROFILE_ID };

interface SandboxState {
  isSandboxMode: boolean;
  enterSandbox: () => void;
  exitSandbox: () => void;
}

export const useSandbox = create<SandboxState>((set) => ({
  isSandboxMode: false,
  enterSandbox: () => {
    resetSandboxMemory();
    set({ isSandboxMode: true });
  },
  exitSandbox: () => {
    clearSandboxMemory();
    set({ isSandboxMode: false });
  },
}));

/** Signed-in id when there is one. Otherwise the practice profile while the sandbox is on. */
export function practiceActorId(userId: string | null | undefined): string | null {
  if (userId) {
    if (useSandbox.getState().isSandboxMode) adoptSandboxProfile(userId);
    return userId;
  }
  if (!useSandbox.getState().isSandboxMode) return null;
  return SANDBOX_PROFILE_ID;
}
