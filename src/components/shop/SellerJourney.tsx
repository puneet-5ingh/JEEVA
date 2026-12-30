/**
 * The seller's road to a live product, drawn as a step tracker:
 * Registration → Documents & KYC → JEEVA verification → Account active → Add products → Product review → Live.
 */
export type SellerJourneyStage = "apply" | "docs" | "review" | "approved" | "products-review" | "live";

const STEPS = [
  { title: "Registration", note: "Business details" },
  { title: "Documents & KYC", note: "PAN, GST, bank proof" },
  { title: "JEEVA verification", note: "Our team checks details" },
  { title: "Account active", note: "Seller panel unlocked" },
  { title: "Add products", note: "Photos, stock, price" },
  { title: "Product review", note: "Quality check" },
  { title: "Live on JEEVA", note: "Visible to customers" },
] as const;

// Index of the step the seller is on, and whether it needs their action.
const POSITION: Record<SellerJourneyStage, { current: number; attention?: boolean }> = {
  apply: { current: 0 },
  docs: { current: 1, attention: true },
  review: { current: 2 },
  approved: { current: 4 },
  "products-review": { current: 5 },
  live: { current: 7 },
};

export default function SellerJourney({ stage, tone = "light" }: { stage: SellerJourneyStage; tone?: "light" | "dark" }) {
  const { current, attention } = POSITION[stage];
  const dark = tone === "dark";
  return (
    <nav aria-label="Your seller journey" className="mt-6 overflow-x-auto pb-1">
      <ol className="flex min-w-[640px] items-start">
        {STEPS.map((step, index) => {
          const done = index < current;
          const active = index === current;
          const needsYou = active && attention;
          return (
            <li key={step.title} className="relative flex flex-1 flex-col items-center text-center" aria-current={active ? "step" : undefined}>
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute right-1/2 top-[13px] h-px w-full ${done || active ? "bg-[#D4AF72]" : dark ? "bg-white/15" : "bg-[#D7D4CB]"}`}
                />
              )}
              <span
                className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-semibold transition ${
                  done
                    ? "border-[#D4AF72] bg-[#D4AF72] text-[#090909]"
                    : needsYou
                      ? "border-[#D4AF72] bg-[#FBF6EA] text-[#9A7B46] ring-4 ring-[#D4AF72]/25"
                      : active
                        ? "border-[#D4AF72] bg-[#090909] text-[#E7C990] ring-4 ring-[#D4AF72]/20"
                        : dark
                          ? "border-white/20 bg-[#111110] text-white/40"
                          : "border-[#D7D4CB] bg-white text-[#A6A39A]"
                }`}
              >
                {done ? "✓" : needsYou ? "!" : index + 1}
              </span>
              <span className={`mt-2 px-1 text-[10px] font-semibold uppercase leading-4 tracking-[0.08em] ${active ? (dark ? "text-[#E7C990]" : "text-[#9A7B46]") : done ? (dark ? "text-[#F5F0E7]" : "text-[#1a1a1a]") : dark ? "text-white/40" : "text-[#A6A39A]"}`}>
                {step.title}
              </span>
              <span className={`mt-0.5 px-1 text-[10px] leading-4 ${dark ? "text-white/40" : "text-[#76736A]"}`}>{needsYou ? "Action needed" : step.note}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
