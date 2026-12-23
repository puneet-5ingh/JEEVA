"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Container } from "@/components/ui/Container";

type Status = {
  orderNumber: string;
  total: number;
  state: "PAID" | "FAILED" | "PENDING";
  providerStatus: string | null;
  note: string | null;
  trackingToken: string | null;
};

function formatINR(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }).format(value);
}

const POLL_MS = 8000;
const MAX_POLLS = 45; // ~6 minutes, then the customer can refresh manually.

export function PaymentReturnClient({ statusRef }: { statusRef: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const polls = useRef(0);

  const check = useCallback(async () => {
    if (!statusRef) {
      setError("This payment link is missing its reference. Please open your order from your account or contact JEEVA support.");
      return;
    }
    setChecking(true);
    try {
      const response = await fetch("/api/checkout/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: statusRef }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to check payment status.");
      setStatus(data as Status);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to check payment status.");
    } finally {
      setChecking(false);
    }
  }, [statusRef]);

  useEffect(() => {
    void check();
  }, [check]);

  useEffect(() => {
    if (!status || status.state !== "PENDING") return;
    if (polls.current >= MAX_POLLS) return;
    const timer = setTimeout(() => {
      polls.current += 1;
      void check();
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [status, check]);

  const heading = !status
    ? "Checking your payment"
    : status.state === "PAID"
      ? "Thank you for your order."
      : status.state === "FAILED"
        ? "Payment was not completed"
        : "Payment is being confirmed";

  return (
    <main className="min-h-[65vh] py-20 sm:py-28">
      <Container>
        <div className="mx-auto max-w-2xl border border-onyx/15 p-8 text-center sm:p-12">
          <p className="text-xs uppercase tracking-luxe text-gold">JEEVA / Payment status</p>
          <h1 className="mt-5 font-display text-4xl sm:text-5xl">{heading}</h1>

          <p className="mt-5 text-sm leading-7 text-mist" aria-live="polite">
            {error
              ? error
              : !status
                ? "Please wait while we verify your payment with the gateway."
                : status.state === "PAID"
                  ? "Your payment has been verified by JEEVA and your order is confirmed."
                  : status.state === "FAILED"
                    ? "Your order has not been charged as paid. You can return to your bag and try again, or choose Cash on Delivery."
                    : "Your order is saved. We confirm it only after the payment gateway verifies the money on our side. Please do not pay again for this order."}
          </p>
          {status?.note && status.state === "PENDING" && <p className="mt-3 text-xs leading-6 text-mist">{status.note}</p>}

          {status && (
            <div className="mt-9 border-y border-onyx/15 py-6 text-left">
              <div className="flex justify-between gap-4 text-sm"><span className="text-mist">Order number</span><strong className="text-right">{status.orderNumber}</strong></div>
              <div className="mt-4 flex justify-between gap-4 text-sm"><span className="text-mist">Order total</span><strong>{formatINR(status.total)}</strong></div>
              <div className="mt-4 flex justify-between gap-4 text-sm"><span className="text-mist">Payment</span><strong>{status.state === "PAID" ? "Paid online" : status.state === "FAILED" ? "Not paid" : "Awaiting confirmation"}</strong></div>
            </div>
          )}

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {status?.state === "PAID" && status.trackingToken && (
              <Link href={`/track?token=${encodeURIComponent(status.trackingToken)}`} className="inline-flex border border-gold px-8 py-4 text-xs uppercase tracking-luxe text-onyx transition hover:bg-gold hover:text-white">Track your order</Link>
            )}
            {status?.state === "PENDING" && (
              <button type="button" onClick={() => { polls.current = 0; void check(); }} disabled={checking} className="inline-flex border border-gold px-8 py-4 text-xs uppercase tracking-luxe text-onyx transition hover:bg-gold hover:text-white disabled:opacity-50">
                {checking ? "Checking…" : "Check again"}
              </button>
            )}
            {status?.state === "FAILED" && (
              <Link href="/checkout" className="inline-flex border border-gold px-8 py-4 text-xs uppercase tracking-luxe text-onyx transition hover:bg-gold hover:text-white">Return to checkout</Link>
            )}
            <Link href="/" className="inline-flex bg-onyx px-8 py-4 text-xs uppercase tracking-luxe text-white transition hover:bg-gold">Continue shopping</Link>
          </div>
        </div>
      </Container>
    </main>
  );
}
