"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

const spring = { type: "spring" as const, stiffness: 500, damping: 30 };

export function PressScale({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div whileTap={{ scale: 0.98 }} transition={spring} className={className}>
      {children}
    </motion.div>
  );
}
