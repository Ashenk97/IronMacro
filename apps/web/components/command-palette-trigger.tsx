"use client";

export function CommandPaletteTrigger() {
  return (
    <button
      id="cmd-k-trigger"
      type="button"
      className="inline-flex h-6 shrink-0 items-center rounded-full border border-zinc-800 bg-black/60 px-2 font-mono text-[10px] tracking-[0.14em] text-zinc-400 tabular-nums hover:border-zinc-700 hover:text-zinc-200"
      aria-label="Open command palette"
      onClick={() => window.dispatchEvent(new Event("ironmacro:command-palette"))}
    >
      <kbd className="font-sans">⌘K</kbd>
    </button>
  );
}
