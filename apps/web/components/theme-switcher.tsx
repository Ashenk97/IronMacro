"use client";

import { motion } from "framer-motion";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const OPTIONS = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
] as const;

type ThemeChoice = (typeof OPTIONS)[number]["id"];

function subscribe() {
  return () => {};
}

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  const active: ThemeChoice =
    theme === "light" || theme === "dark" || theme === "system" ? theme : "system";

  function select(next: ThemeChoice) {
    if (next === active) return;
    document.documentElement.classList.add("theme-transition");
    window.setTimeout(() => {
      document.documentElement.classList.remove("theme-transition");
    }, 300);
    setTheme(next);
  }

  if (!mounted) {
    return (
      <div
        aria-hidden
        className="h-9 w-[13.5rem] rounded-full border border-zinc-200 bg-zinc-100 dark:border-zinc-900 dark:bg-zinc-900"
      />
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="relative flex h-9 items-stretch rounded-full border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-900 dark:bg-zinc-900"
    >
      {OPTIONS.map((option) => {
        const selected = active === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => select(option.id)}
            className="relative z-10 min-w-[4.25rem] flex-1 px-2.5 text-xs font-medium text-zinc-500 transition-colors aria-checked:text-zinc-950 dark:text-zinc-400 dark:aria-checked:text-zinc-100"
          >
            {selected ? (
              <motion.span
                layoutId="theme-switcher-pill"
                className="absolute inset-0 rounded-full border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
