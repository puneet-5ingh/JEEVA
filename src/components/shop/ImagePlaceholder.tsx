/** Shown where a product has no photo yet: a quiet ivory panel with the JEEVA monogram instead of an empty grey box. */
export default function ImagePlaceholder({ label = "Photo coming soon", size = "card" }: { label?: string; size?: "card" | "large" }) {
  const large = size === "large";
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_30%_20%,#F8F8F8_0%,#E9E9E9_55%,#DFDFDF_100%)]">
      <span aria-hidden="true" className={`pointer-events-none absolute border border-[#8A8A8A]/25 ${large ? "inset-6" : "inset-3"}`} />
      <span aria-hidden="true" className={`font-display leading-none text-[#8A8A8A]/70 ${large ? "text-8xl" : "text-5xl"}`}>J</span>
      <span aria-hidden="true" className={`mt-3 h-px bg-[#8A8A8A]/45 ${large ? "w-16" : "w-10"}`} />
      <span className={`mt-3 px-3 text-center uppercase text-[#7C7C7C] ${large ? "text-[11px] tracking-[0.3em]" : "text-[8px] tracking-[0.18em] sm:text-[9px] sm:tracking-[0.26em]"}`}>{label}</span>
    </div>
  );
}
