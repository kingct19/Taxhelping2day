"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { ease } from "@/lib/motion";

export function ReturnPanelFade({ panel, children, mode = "popLayout" }: { panel: string; children: ReactNode; mode?: "sync" | "wait" | "popLayout" }) {
  const reduce = useReducedMotion();

  return (
    <div className="relative min-w-0">
      <AnimatePresence mode={mode} initial={false}>
        <motion.div
          className="min-w-0"
          key={panel}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduce ? { opacity: 1 } : { opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.24, ease: ease.out }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
