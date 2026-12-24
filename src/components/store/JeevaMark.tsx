import { useId } from "react";

/**
 * The JEEVA mark: an infinity ribbon. One diagonal sweep is drawn bold (the front of the ribbon), the
 * other fine (the back), like a pen-drawn lemniscate, finished in polished silver-to-ink.
 * `tone` sets the finish for light or dark backgrounds; `engraved` cuts "JEEVA · JEEVA" along the ribbon
 * (use it only at large sizes, where the letters can be read).
 */
export default function JeevaMark({ className = "h-4 w-8", tone = "ink", title, engraved = false }: { className?: string; tone?: "ink" | "light"; title?: string; engraved?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const id = `jeeva-inf-${tone}-${uid}`;
  const back = tone === "ink" ? "#8A8A8A" : "rgba(255,255,255,0.55)";
  return (
    <svg viewBox="0 0 48 24" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} fill="none">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="48" y2="24" gradientUnits="userSpaceOnUse">
          {tone === "ink" ? (
            <><stop offset="0" stopColor="#0A0A0A" /><stop offset="0.45" stopColor="#3A3A3A" /><stop offset="0.6" stopColor="#9A9A9A" /><stop offset="1" stopColor="#0A0A0A" /></>
          ) : (
            <><stop offset="0" stopColor="#FFFFFF" /><stop offset="0.5" stopColor="#BDBDBD" /><stop offset="1" stopColor="#FFFFFF" /></>
          )}
        </linearGradient>
      </defs>
      {/* back of the ribbon */}
      <path d="M24 12C20 6.5 15 4 11 4C7 4 4 7.5 4 12M24 12C28 17.5 33 20 37 20C41 20 44 16.5 44 12" stroke={back} strokeWidth="2.6" strokeLinecap="round" />
      {/* front sweep: lower-left loop through the crossing into the upper-right loop */}
      <path d="M4 12C4 16.5 7 20 11 20C15 20 20 17.5 24 12C28 6.5 33 4 37 4C41 4 44 7.5 44 12" stroke={`url(#${id})`} strokeWidth="4.6" strokeLinecap="round" />
      {/* "JEEVA · JEEVA" engraved along the ribbon (for large sizes) */}
      {engraved && (
        <>
          <defs>
            <path id={`${id}-f`} d="M4 12C4 16.5 7 20 11 20C15 20 20 17.5 24 12C28 6.5 33 4 37 4C41 4 44 7.5 44 12" />
          </defs>
          <text fontSize="2.5" fontWeight="800" letterSpacing="0.45" dominantBaseline="central" fill={tone === "ink" ? "rgba(255,255,255,0.78)" : "rgba(10,10,10,0.7)"} style={{ fontFamily: "var(--font-wordmark-web), sans-serif" }}>
            <textPath href={`#${id}-f`} startOffset="2">{"JEEVA · ".repeat(6)}</textPath>
          </text>
        </>
      )}
      {/* a fine highlight along the front sweep */}
      <path d="M8 16.6C9 17.6 10 18 11 18C14.2 18 18.6 15.8 22 11.4" stroke={tone === "ink" ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.9)"} strokeWidth="0.7" strokeLinecap="round" />
    </svg>
  );
}
