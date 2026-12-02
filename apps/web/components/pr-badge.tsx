import { cn } from "cn";

/** Ultra-minimal monochrome PR chip using the single accent color. */
export function PrBadge({ label, className }: { label: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border border-accent px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-accent uppercase tabular-nums",
        className,
      )}
    >
      {label}
    </span>
  );
}
