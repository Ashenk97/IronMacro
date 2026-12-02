"use client";

export function CommandPaletteTrigger() {
  return (
    <button
      type="button"
      className="hidden rounded border border-zinc-800 bg-black px-1.5 py-0.5 text-[10px] tracking-wider text-zinc-500 hover:border-zinc-700 hover:text-zinc-300 sm:inline"
      aria-label="Open command palette"
      onClick={() => window.dispatchEvent(new Event("ironmacro:command-palette"))}
    >
      <kbd className="font-sans">⌘K</kbd>
    </button>
  );
}
