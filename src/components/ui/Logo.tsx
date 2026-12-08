"use client";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { brand } from "@/config/brand";

/** Animated wordmark: letters fade in one by one. */
export function Logo({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <Link href="/" aria-label={`${brand.name} home`} className={`font-display tracking-[0.35em] ${className}`}>
      {brand.name.split("").map((ch, i) => (
        <motion.span
          key={i}
          className="inline-block"
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 * i, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          {ch}
        </motion.span>
      ))}
    </Link>
  );
}
