import JeevaMark from "@/components/store/JeevaMark";

/**
 * The JEEVA wordmark with the two E's drawn as one infinity ribbon: J ∞ VA. Reads "JEEVA" to screen
 * readers. Size it with font-size; the ribbon scales with the letters.
 */
export default function JeevaLogo({ className = "", tone = "ink" }: { className?: string; tone?: "ink" | "light" }) {
  return (
    <span role="img" aria-label="JEEVA" className={`jeeva-wordmark inline-flex items-center leading-none ${className}`}>
      <span aria-hidden="true">J</span>
      <JeevaMark tone={tone} className="mx-[0.06em] h-[0.78em] w-[1.62em] translate-y-[-0.01em]" />
      <span aria-hidden="true">VA</span>
    </span>
  );
}
