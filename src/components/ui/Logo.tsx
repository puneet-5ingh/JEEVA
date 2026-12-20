"use client";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { brand } from "@/config/brand";

export type LogoAnimation = "FADE" | "NONE" | "SHIMMER";

/**
 * Animated wordmark. FADE (default): letters fade in one by one.
 * NONE: static. SHIMMER: fade in, then a slow gold glow. Reduced-motion users always get the static wordmark.
 */
export function Logo({ className = "", animation = "FADE" }: { className?: string; animation?: LogoAnimation }) {
  const reduce = useReducedMotion();
  const mode: LogoAnimation = reduce ? "NONE" : animation;
  return (
    <Link href="/" aria-label={`${brand.name} home`} className={`font-display tracking-[0.35em] ${className}`}>
      {brand.name.split("").map((ch, i) => {
        if (mode === "NONE") return <span key={i} className="inline-block">{ch}</span>;
        if (mode === "SHIMMER") {
          return (
            <motion.span
              key={i}
              className="inline-block"
              initial={{ opacity: 0, y: 8 }}
              animate={{
                opacity: 1,
                y: 0,
                textShadow: ["0 0 0px rgba(185,154,104,0)", "0 0 12px rgba(185,154,104,0.55)", "0 0 0px rgba(185,154,104,0)"],
              }}
              transition={{
                opacity: { delay: 0.08 * i, duration: 0.6, ease: [0.22, 1, 0.36, 1] },
                y: { delay: 0.08 * i, duration: 0.6, ease: [0.22, 1, 0.36, 1] },
                textShadow: { delay: 0.8 + 0.06 * i, duration: 3.6, repeat: Infinity, ease: "easeInOut" },
              }}
            >
              {ch}
            </motion.span>
          );
        }
        return (
          <motion.span
            key={i}
            className="inline-block"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 * i, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            {ch}
          </motion.span>
        );
      })}
    </Link>
  );
}
