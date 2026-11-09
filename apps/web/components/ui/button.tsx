"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { motion } from "framer-motion"
import { cn } from "cn"

import { buttonVariants, type VariantProps } from "@/components/ui/button-variants"

const spring = { type: "spring" as const, stiffness: 500, damping: 30 }

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  const button = (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )

  if (variant !== "default") return button

  const full = typeof className === "string" && className.split(/\s+/).includes("w-full")
  return (
    <motion.div
      whileTap={props.disabled ? undefined : { scale: 0.98 }}
      transition={spring}
      className={cn(full ? "flex w-full" : "inline-flex", props.disabled && "pointer-events-none")}
    >
      {button}
    </motion.div>
  )
}

export { Button, buttonVariants }
