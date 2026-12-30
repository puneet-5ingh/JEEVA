"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type RazorpayCheckout = new (options: Record<string, unknown>) => { open: () => void };

function loadRazorpay(): Promise<RazorpayCheckout | null> {
  return new Promise((resolve) => {
    const current = (window as unknown as { Razorpay?: RazorpayCheckout }).Razorpay;
    if (current) return resolve(current);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve((window as unknown as { Razorpay?: RazorpayCheckout }).Razorpay ?? null);
    script.onerror = () => resolve(null);
    document.body.appendChild(script);
  });
}

/** Pays an unpaid online order again while its items are still held. */
export default function CompletePaymentButton({ orderId, holdUntil, compact = false }: { orderId: string; holdUntil: string; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const until = new Date(holdUntil).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

  async function pay() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/customer/orders/${orderId}/pay`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || "Payment could not be started.");
      const Razorpay = await loadRazorpay();
      if (!Razorpay) throw new Error("Could not load the payment window. Check your internet and try again.");
      new Razorpay({
        key: data.razorpay.keyId,
        amount: data.razorpay.amount,
        currency: data.razorpay.currency,
        order_id: data.razorpay.orderId,
        name: "JEEVA",
        description: `Payment for order ${data.orderNumber}`,
        theme: { color: "#B99A68" },
        modal: { ondismiss: () => { setBusy(false); setMessage("Payment window closed. Your order is still waiting for payment."); } },
        handler: async (result: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const verify = await fetch("/api/checkout/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(result),
            });
            const verified = await verify.json().catch(() => ({}));
            if (!verify.ok || !verified.ok) throw new Error(verified.error || "Payment received but not yet confirmed. Please check again in a minute.");
            setMessage("Payment received. Your order is confirmed.");
            router.refresh();
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "Payment could not be confirmed.");
          } finally {
            setBusy(false);
          }
        },
      }).open();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Payment could not be started.");
      setBusy(false);
    }
  }

  return (
    <div className={compact ? "" : "mt-6 border border-[#D4AF72]/60 bg-[#FBF6EA] p-5"}>
      {!compact && (
        <>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9A7B46]">Payment pending</p>
          <p className="mt-2 text-sm text-neutral-800">Your order is not confirmed yet. Complete the payment by {until} to keep your items.</p>
        </>
      )}
      <button
        type="button"
        onClick={() => void pay()}
        disabled={busy}
        className={`${compact ? "" : "mt-4 "}bg-onyx px-6 py-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-ivory transition hover:bg-[#1a1a1a] disabled:opacity-60`}
      >
        {busy ? "Opening payment…" : "Complete payment"}
      </button>
      {message && <p role="status" className="mt-3 text-xs text-neutral-700">{message}</p>}
    </div>
  );
}
