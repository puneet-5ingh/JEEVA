import type { Config } from "tailwindcss";

// Design tokens from the brand brief.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Storefront palette comes from CSS variables (globals.css), so the whole look changes in one place.
        ok: { DEFAULT: "rgb(var(--jeeva-ok) / <alpha-value>)", soft: "rgb(var(--jeeva-ok-soft) / <alpha-value>)" },
        warn: { DEFAULT: "rgb(var(--jeeva-warn) / <alpha-value>)", soft: "rgb(var(--jeeva-warn-soft) / <alpha-value>)" },
        alert: { DEFAULT: "rgb(var(--jeeva-alert) / <alpha-value>)", soft: "rgb(var(--jeeva-alert-soft) / <alpha-value>)" },
        onyx: "rgb(var(--jeeva-onyx) / <alpha-value>)", // ink and deep surfaces
        charcoal: "rgb(var(--jeeva-charcoal) / <alpha-value>)", // secondary deep surface
        gold: { DEFAULT: "rgb(var(--jeeva-gold) / <alpha-value>)", soft: "rgb(var(--jeeva-gold-soft) / <alpha-value>)", deep: "rgb(var(--jeeva-gold-deep) / <alpha-value>)" },
        ivory: "rgb(var(--jeeva-ivory) / <alpha-value>)", // page background
        mist: "rgb(var(--jeeva-mist) / <alpha-value>)", // secondary text
        emerald: { DEFAULT: "rgb(var(--jeeva-emerald) / <alpha-value>)", soft: "rgb(var(--jeeva-emerald-soft) / <alpha-value>)" },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        serif: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      letterSpacing: { luxe: "0.22em" },
      transitionTimingFunction: { luxe: "cubic-bezier(0.22, 1, 0.36, 1)" },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: { shimmer: "shimmer 1.6s infinite" },
    },
  },
  plugins: [],
};
export default config;
