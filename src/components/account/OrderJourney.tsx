/**
 * The customer's order road, step by step: placed → paid → seller → packed → courier → delivered → return window → complete.
 * Worked out from the order status, its payment and the latest shipment.
 */
type JourneyInput = {
  status: string;
  paid: boolean;
  cod: boolean;
  shipmentStatus: string | null;
  deliveredAt: Date | null;
  returnWindowDays: number;
};

const STEPS = [
  "Order placed",
  "Payment confirmed",
  "Sent to seller",
  "Seller accepted",
  "Packed",
  "Pickup requested",
  "Picked up",
  "In transit",
  "Out for delivery",
  "Delivered",
  "Return window",
  "Order complete",
] as const;

const DELIVERY_PROBLEM = ["NDR", "FAILED", "LOST", "DAMAGED"];

function position(input: JourneyInput, now: Date): { current: number; problem?: string } {
  const { status, shipmentStatus: ship } = input;
  if (status === "DELIVERED" || status === "FULFILLED" || ship === "DELIVERED") {
    const delivered = input.deliveredAt ?? now;
    const windowOpen = now.getTime() - delivered.getTime() < input.returnWindowDays * 86_400_000;
    return { current: windowOpen ? 10 : 12 };
  }
  if (ship && DELIVERY_PROBLEM.includes(ship)) return { current: 8, problem: "Delivery attempt failed. Our team is on it." };
  if (status === "OUT_FOR_DELIVERY" || ship === "OUT_FOR_DELIVERY") return { current: 8 };
  if (ship === "IN_TRANSIT" || status === "SHIPPED") return { current: 7 };
  if (ship === "PICKED_UP") return { current: 7 };
  if (ship === "CREATED") return { current: 6 };
  if (status === "PACKING" || status === "PARTIALLY_FULFILLED") return { current: 5 };
  if (status === "PROCESSING") return { current: 4 };
  if (status === "CONFIRMED" || status === "ON_HOLD" || status === "EXCEPTION") {
    return { current: 3, problem: status === "ON_HOLD" || status === "EXCEPTION" ? "Your order is on hold. Our team will update you." : undefined };
  }
  // Placed but not paid yet (online) or awaiting COD confirmation.
  if (!input.paid && !input.cod) return { current: 1 };
  return { current: 2 };
}

export default function OrderJourney(input: JourneyInput) {
  const now = new Date();
  const ended = ["CANCELLED", "RETURN_REQUESTED", "RETURNED", "REFUNDED"].includes(input.status);
  const { current, problem } = position(input, now);
  const endedNote: Record<string, string> = {
    CANCELLED: "This order was cancelled.",
    RETURN_REQUESTED: "Your return request is being handled.",
    RETURNED: "This order was returned.",
    REFUNDED: "This order was refunded.",
  };
  return (
    <section className="mt-8 border border-onyx/10 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl">Order journey</h2>
        {!ended && <p className="text-[10px] uppercase tracking-[0.2em] text-gold-deep">{current >= 12 ? "Complete" : `Step ${Math.min(current + 1, 12)} of 12`}</p>}
      </div>
      {ended ? (
        <p className="mt-3 text-sm text-neutral-700">{endedNote[input.status]}</p>
      ) : (
        <>
          {problem && <p className="mt-3 border border-warn/40 bg-warn-soft px-4 py-2 text-xs text-warn">{problem}</p>}
          <ol className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-6">
            {STEPS.map((step, index) => {
              const done = index < current;
              const active = index === current;
              return (
                <li key={step} className="flex items-center gap-2.5" aria-current={active ? "step" : undefined}>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${
                      done
                        ? "border-[#D4AF72] bg-[#D4AF72] text-[#090909]"
                        : active
                          ? problem
                            ? "border-warn bg-warn-soft text-warn"
                            : "border-[#D4AF72] bg-onyx text-[#E7C990] ring-4 ring-[#D4AF72]/20"
                          : "border-[#D7D4CB] text-[#A6A39A]"
                    }`}
                  >
                    {done ? "✓" : active && problem ? "!" : index + 1}
                  </span>
                  <span className={`text-[11px] leading-4 ${done ? "text-onyx" : active ? "font-semibold text-gold-deep" : "text-[#A6A39A]"}`}>{step}</span>
                </li>
              );
            })}
          </ol>
          {current === 10 && (
            <p className="mt-5 text-xs text-neutral-600">You can request a return or exchange within {input.returnWindowDays} days of delivery from the options below.</p>
          )}
        </>
      )}
    </section>
  );
}
