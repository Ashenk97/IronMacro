"use client";

import { motion } from "framer-motion";
import { forwardRef, useId, useState, type ComponentProps } from "react";

const spring = { type: "spring" as const, stiffness: 420, damping: 32 };

type InvisibleInputProps = Omit<ComponentProps<"input">, "placeholder"> & {
  label: string;
};

export const InvisibleInput = forwardRef<HTMLInputElement, InvisibleInputProps>(function InvisibleInput(
  { label, id, className, value, defaultValue, onChange, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [typed, setTyped] = useState(() => String(value ?? defaultValue ?? "").length > 0);
  const floated = value !== undefined ? String(value).length > 0 : typed;

  return (
    <div className={className ? `relative pt-5 ${className}` : "relative pt-5"}>
      <motion.label
        htmlFor={inputId}
        initial={false}
        animate={floated ? { y: 0, scale: 0.72 } : { y: 22, scale: 1 }}
        transition={spring}
        style={{ originX: 0, originY: 0 }}
        className="pointer-events-none absolute top-0 left-0 text-base text-muted-foreground"
      >
        {label}
      </motion.label>
      <input
        {...props}
        ref={ref}
        id={inputId}
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        onChange={(event) => {
          if (value === undefined) setTyped(event.target.value.length > 0);
          onChange?.(event);
        }}
        className="w-full border-0 border-b border-zinc-300 bg-transparent px-0 py-2 text-base tabular-nums outline-none focus:border-accent disabled:opacity-40 dark:border-zinc-700 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </div>
  );
});
