let kick: (() => void) | null = null;

/** The fetch wrapper calls this after it caches a write. The recovery service registers the kick. */
export function setRecoveryKick(listener: () => void): () => void {
  kick = listener;
  return () => {
    if (kick === listener) kick = null;
  };
}

export function kickRecovery(): void {
  kick?.();
}
