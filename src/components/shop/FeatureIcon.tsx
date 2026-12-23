import type { FeatureIconKey } from "@/lib/rich-content";

/** Line icons for the product icon row (24×24, drawn with the current text colour). */
const PATHS: Record<FeatureIconKey, string> = {
  leaf: "M5 19c0-8 5-13 14-14-1 9-6 14-14 14Zm0 0 7-7",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z",
  sparkle: "M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M18 6l-2.5 2.5m-7 7L6 18",
  drop: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z",
  wash: "M4 7h16l-1.5 11a2 2 0 0 1-2 1.7h-9a2 2 0 0 1-2-1.7L4 7Zm2.5 4c1.5 1 3 1 5.5 0s4 -1 5.5 0",
  gift: "M4 10h16v10H4V10Zm-1-3h18v3H3V7Zm9 0v13M12 7S10.5 3 8 4s1 3 4 3Zm0 0s1.5-4 4-3-1 3-4 3Z",
  shield: "M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Zm-3 9 2 2 4-4",
  truck: "M3 6h11v9H3V6Zm11 3h4l3 3v3h-7V9ZM7 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  return: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4",
  snow: "M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9 4.5l3 2 3-2M9 19.5l3-2 3 2",
  feather: "M20 4c-7 0-13 5-13 12v4m0-4h7M9 12h6c3 0 5-3 5-8",
  recycle: "M7 19H4l3-5m10 5h3l-3-5M9 5l3-2 3 5M7 14l-3 5m16 0-3-5M12 3l3 5",
  star: "m12 3 2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.8L12 3Z",
  check: "M5 12.5 10 17 19 7",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4.5l3 2",
  hand: "M8 12V6.5a1.5 1.5 0 0 1 3 0V11m0-5.5V5a1.5 1.5 0 0 1 3 0v6m0-4a1.5 1.5 0 0 1 3 0v6c0 4-3 7-7 7-3 0-5-2-6-4l-2-4a1.5 1.5 0 0 1 2.6-1.5L8 12",
  award: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm-3.5-1.2L7 21l5-2.5 5 2.5-1.5-7.2",
  ruler: "M3 17 17 3l4 4L7 21l-4-4Zm4-4 2 2m1-5 2 2m1-5 2 2",
  lock: "M6 10h12v10H6V10Zm2 0V7a4 4 0 0 1 8 0v3m-4 4v3",
};

export const FEATURE_ICON_LABELS: Record<FeatureIconKey, string> = {
  leaf: "Natural", heart: "Gentle", sparkle: "Shine", drop: "Moisture", wash: "Washable", gift: "Gift-ready", shield: "Protected",
  truck: "Delivery", return: "Easy returns", sun: "Summer", snow: "Cool", feather: "Lightweight", recycle: "Eco", star: "Premium",
  check: "Quality", clock: "Long-lasting", hand: "Handmade", award: "Certified", ruler: "True to size", lock: "Secure",
};

export default function FeatureIcon({ name, className = "h-5 w-5" }: { name: FeatureIconKey; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
