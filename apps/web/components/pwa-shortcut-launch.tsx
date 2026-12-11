"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { QUICK_LOG_EVENT } from "@/lib/shortcut-sheet";
import { shortcutForAction, shortcutPath } from "@/lib/pwa-shortcuts";

/** Opens the sheet or screen named by a desktop PWA shortcut query. */
export function PwaShortcutLaunch() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const action = params.get("action");
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const shortcut = shortcutForAction(action);
    if (!shortcut) return;
    const path = shortcutPath(shortcut.url);
    if (pathname !== path) {
      router.replace(shortcut.url);
      return;
    }
    const key = `${pathname}:${shortcut.action}`;
    if (handled.current === key) return;
    handled.current = key;
    let poll = 0;
    let stop = 0;
    if (shortcut.action === "quick-log") {
      window.dispatchEvent(new Event(QUICK_LOG_EVENT));
    } else if (shortcut.targetId) {
      const id = shortcut.targetId;
      if (!revealTarget(id)) {
        poll = window.setInterval(() => {
          if (revealTarget(id)) window.clearInterval(poll);
        }, 50);
        stop = window.setTimeout(() => window.clearInterval(poll), 2000);
      }
    }
    const hash = window.location.hash;
    window.history.replaceState(window.history.state, "", `${pathname}${hash}`);
    return () => {
      window.clearInterval(poll);
      window.clearTimeout(stop);
    };
  }, [action, pathname, router]);

  return null;
}

function revealTarget(id: string): boolean {
  const node = document.getElementById(id);
  if (!node) return false;
  node.scrollIntoView({ block: "center" });
  const field = node.querySelector("input");
  if (field instanceof HTMLInputElement) {
    field.focus();
    field.select();
  }
  return true;
}
