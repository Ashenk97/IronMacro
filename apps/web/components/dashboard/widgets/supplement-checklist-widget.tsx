"use client";

import { useSandbox } from "@ironmacro/db";
import { useEffect } from "react";

import { localDateISO, SUPPLEMENT_STACK } from "@/lib/nutrition";
import { useSupplementStack } from "@/lib/supplement-stack-store";
import { cn } from "cn";

export function SupplementChecklistWidget() {
  const taken = useSupplementStack((state) => state.taken);
  const ready = useSupplementStack((state) => state.ready);
  const notice = useSupplementStack((state) => state.notice);
  const sandbox = useSandbox((state) => state.isSandboxMode);

  useEffect(() => {
    void useSupplementStack.getState().hydrate(localDateISO());
  }, [sandbox]);

  const done = SUPPLEMENT_STACK.filter((item) => taken[item.slug]).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="font-mono text-[10px] tracking-wider text-zinc-500 uppercase tabular-nums">
        {ready ? `${done} / ${SUPPLEMENT_STACK.length} taken` : "Loading…"}
      </p>
      <ul className="flex flex-col gap-2">
        {SUPPLEMENT_STACK.map((item) => {
          const checked = taken[item.slug] === true;
          return (
            <li key={item.slug}>
              <button
                type="button"
                disabled={!ready}
                onClick={() => void useSupplementStack.getState().toggleTaken(item.slug)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-lg border border-zinc-800 px-3 py-2 text-left text-sm transition-colors",
                  checked ? "bg-zinc-900 text-zinc-100" : "bg-transparent text-muted-foreground",
                )}
              >
                <span>{item.name}</span>
                <span className="font-mono text-[10px] tracking-wider uppercase">{checked ? "Done" : "Open"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
    </div>
  );
}
