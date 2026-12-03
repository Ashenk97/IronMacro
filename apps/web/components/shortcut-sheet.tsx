"use client";

import { TIME_HORIZONS } from "@ironmacro/db";
import { useEffect, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDashboardFilterStore } from "@/lib/dashboard-filter-store";
import {
  DASHBOARD_SHORTCUTS,
  QUICK_LOG_EVENT,
  REST_TIMER_EVENT,
  dashboardHotkey,
  isCheatSheetToggle,
} from "@/lib/shortcut-sheet";

export function ShortcutSheet() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (isCheatSheetToggle(event)) {
        event.preventDefault();
        setOpen((current) => !current);
        return;
      }
      if (open) return;
      const hotkey = dashboardHotkey(event);
      if (!hotkey) return;
      event.preventDefault();
      if (hotkey.id === "quick-log") {
        window.dispatchEvent(new Event(QUICK_LOG_EVENT));
        return;
      }
      if (hotkey.id === "rest-timer") {
        window.dispatchEvent(new Event(REST_TIMER_EVENT));
        return;
      }
      const horizon = TIME_HORIZONS[hotkey.index];
      if (horizon) useDashboardFilterStore.getState().setHorizon(horizon);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md overflow-hidden border-zinc-800 bg-black p-0 font-mono text-zinc-100 shadow-none">
        <DialogHeader className="border-b border-zinc-800 px-4 py-3">
          <DialogTitle className="font-mono text-[11px] font-medium tracking-[0.16em] text-zinc-500 uppercase">
            Shortcuts
          </DialogTitle>
          <DialogDescription className="sr-only">Keyboard shortcuts available on the dashboard.</DialogDescription>
        </DialogHeader>
        <table className="w-full border-collapse text-[13px]">
          <caption className="sr-only">Dashboard keyboard shortcuts</caption>
          <tbody>
            {DASHBOARD_SHORTCUTS.map((row) => (
              <tr key={row.action} className="border-t border-zinc-800 first:border-t-0">
                <th scope="row" className="w-28 px-4 py-3 text-left font-medium text-zinc-100">
                  {row.keys}
                </th>
                <td className="px-4 py-3 text-right text-zinc-400">{row.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DialogContent>
    </Dialog>
  );
}
