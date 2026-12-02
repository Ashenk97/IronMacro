import { cn } from "cn";
import type { HTMLAttributes, ReactNode } from "react";

type MeasureSize = "lg" | "md" | "sm";

const FIGURE: Record<MeasureSize, string> = {
  lg: "text-figure",
  md: "text-figure-md",
  sm: "text-figure-sm",
};

/** Large mono figure paired with a tiny uppercase geometric unit — no colon or parentheses. */
export function Measure({
  value,
  unit,
  size = "lg",
  className,
  unitClassName,
  ...rest
}: {
  value: ReactNode;
  unit: string;
  size?: MeasureSize;
  className?: string;
  unitClassName?: string;
} & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn("inline-flex items-baseline gap-1.5", className)} data-numeric {...rest}>
      <span className={FIGURE[size]}>{value}</span>
      <span className={cn("text-unit text-muted-foreground", unitClassName)}>{unit}</span>
    </span>
  );
}

/** Horizontal stack of measures for macro rows (kcal · protein · carbs · fat). */
export function MeasureRow({
  items,
  size = "sm",
  className,
}: {
  items: readonly { value: ReactNode; unit: string }[];
  size?: MeasureSize;
  className?: string;
}) {
  return (
    <span className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-1", className)}>
      {items.map((item, index) => (
        <Measure key={`${item.unit}-${index}`} value={item.value} unit={item.unit} size={size} />
      ))}
    </span>
  );
}
