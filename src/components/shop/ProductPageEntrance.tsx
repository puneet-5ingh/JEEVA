"use client";

import { useEffect, useLayoutEffect, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";

// Product pages always open at the top, instantly, then ease in with a slow luxury rise.
function scrollToTopInstantly() {
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  window.scrollTo(0, 0);
  root.style.scrollBehavior = previous;
}

export function ProductPageEntrance({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();

  useLayoutEffect(() => {
    scrollToTopInstantly();
  }, []);
  // Runs again after the router finishes its own scroll reset, so the page never settles mid-way.
  useEffect(() => {
    const timer = window.setTimeout(scrollToTopInstantly, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
