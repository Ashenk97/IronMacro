"use client";

import { cn } from "cn";
import { useEffect, useId, useRef, useState } from "react";

import { EmptyStateIllustration, type EmptyScene } from "@/components/empty-state/empty-state-illustration";
import { Button } from "@/components/ui/button";

export type EmptyStateCardProps = {
  scene: EmptyScene;
  /** Geometric uppercase headline — tracking is applied in the card. */
  headline: string;
  /** Single muted sentence for the next action. */
  description: string;
  /** Ghost CTA label, e.g. "+ Add first exercise". */
  actionLabel: string;
  /** Label for the manual entry field inside the modal. */
  entryLabel: string;
  entryPlaceholder?: string;
  /** Called with the trimmed entry value; modal closes after a successful submit. */
  onSubmit: (value: string) => void;
  className?: string;
};

/**
 * Unified empty panel: illustration + tight headline + muted cue + ghost CTA → entry modal.
 */
export function EmptyStateCard({
  scene,
  headline,
  description,
  actionLabel,
  entryLabel,
  entryPlaceholder,
  onSubmit,
  className,
}: EmptyStateCardProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const fieldId = useId();

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [open]);

  function close() {
    setOpen(false);
    setValue("");
  }

  function submit() {
    const trimmed = value.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      return;
    }
    onSubmit(trimmed);
    close();
  }

  return (
    <div className={cn("flex flex-col items-center gap-4 px-4 py-8 text-center", className)}>
      <EmptyStateIllustration scene={scene} label={headline} />
      <div className="flex max-w-sm flex-col items-center gap-2">
        <h3 className="text-unit tracking-[0.1em] text-foreground">{headline}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-unit tracking-[0.08em] text-muted-foreground hover:text-foreground"
        onClick={() => setOpen(true)}
      >
        {actionLabel}
      </Button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 dark:bg-black/80"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-md rounded-xl border border-zinc-800 bg-background p-5 shadow-none"
          >
            <p id={titleId} className="text-unit tracking-[0.1em] text-muted-foreground">
              {entryLabel}
            </p>
            <form
              className="mt-4 flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <input
                ref={inputRef}
                id={fieldId}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={entryPlaceholder}
                aria-label={entryLabel}
                className="h-10 w-full border-0 border-b border-zinc-300 bg-transparent px-0 text-base outline-none focus:border-accent dark:border-zinc-700"
              />
              <div className="flex items-center justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={close}>
                  Cancel
                </Button>
                <Button type="submit" variant="outline" size="sm">
                  Add
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
