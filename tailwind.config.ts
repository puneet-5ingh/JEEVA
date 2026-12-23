import type { Config } from "tailwindcss";

// Design tokens from the brand brief.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        onyx: "#090909", // primary
        charcoal: "#171717", // secondary
        gold: { DEFAULT: "#D4AF72", soft: "#E6CDA3", deep: "#B58E4F" }, // champagne accent
        ivory: "#F8F6F1", // background
        mist: "#A5A5A5", // secondary text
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
