"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CART_UPDATED_EVENT } from "@/components/shop/AddToBagAnimation";
import { useCardColor } from "@/components/shop/CardColors";

/**
 * Round bag button on the card photo. On a computer it widens to show "Add to bag" on hover (125 ms);
 * after a successful add the bag turns into a tick. Products with several sizes open the product page
 * so the shopper chooses the size.
 */
export default function CardQuickAdd({ productId, title, href }: { productId: string; title: string; href: string }) {
  const router = useRouter();
  const color = useCardColor();
  const [state, setState] = useState<"idle" | "busy" | "added" | "error">("idle");

  async function add(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (state === "busy") return;
    setState("busy");
    try {
      const pick = await fetch("/api/cart/quick-add", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId, color: color.name }) });
      const data = (await pick.json().catch(() => ({}))) as { variantId?: string; choose?: boolean; href?: string };
      if (data.choose) { setState("idle"); router.push(data.href ?? href); return; }
      if (!pick.ok || !data.variantId) throw new Error("unavailable");
      const added = await fetch("/api/cart/items", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ variantId: data.variantId, quantity: 1 }) });
      if (!added.ok) throw new Error("not added");
      window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT, { detail: { added: 1 } }));
      setState("added");
      window.setTimeout(() => setState("idle"), 2200);
    } catch {
      setState("error");
      window.setTimeout(() => setState("idle"), 2200);
    }
  }

  const label = state === "added" ? "Added" : state === "error" ? "Try again" : "Add to bag";
  return (
    <button
      type="button"
      onClick={(e) => void add(e)}
      aria-label={state === "added" ? `${title} added to bag` : `Add ${title} to bag`}
      className="group/bag absolute bottom-2.5 right-2.5 z-[3] flex h-9 min-w-9 items-center justify-center gap-0 rounded-full bg-white px-[10px] text-[#0A0A0A] shadow-[0_2px_10px_-4px_rgba(0,0,0,.25)] transition-[gap,padding] duration-[125ms] ease-out [@media(hover:hover)]:hover:gap-1.5 [@media(hover:hover)]:hover:px-3.5"
    >
      <span aria-hidden="true" className="grid h-4 w-4 place-items-center">
        {state === "added" ? (
          <svg viewBox="0 0 16 16" className="jeeva-tick h-4 w-4"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : (
          <svg viewBox="0 0 16 16" className={`h-4 w-4 ${state === "busy" ? "animate-pulse" : ""}`}><path d="M3.5 5.5h9l-.7 8h-7.6l-.7-8Z M6 5.5V4.6a2 2 0 0 1 4 0v.9" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" /><path d="M8 8v3M6.5 9.5h3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg>
        )}
      </span>
      <span className="max-w-0 overflow-hidden whitespace-nowrap text-[12px] font-medium transition-[max-width] duration-[125ms] ease-out [@media(hover:hover)]:group-hover/bag:max-w-[80px]">{label}</span>
    </button>
  );
}
