"use client";

import { useState } from "react";

export default function CodVerifyForm({ orderNumber, email }: { orderNumber: string; email: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  async function send(action: "verify" | "resend") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/customer/orders/cod-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ orderNumber, email, action, ...(action === "verify" ? { code } : {}) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to confirm the order right now.");
      if (action === "verify") {
        setConfirmed(true);
        setMessage(data.message || "Your order is confirmed.");
      } else {
        setMessage(data.message || "A new code has been sent.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error.");
    } finally {
      setBusy(false);
    }
  }

  if (confirmed) {
    return <div className="mt-8 border border-onyx/15 p-5 text-left text-sm leading-6">{message}</div>;
  }

  return (
    <div className="mt-8 border border-onyx/15 p-5 text-left">
      <p className="text-sm font-medium">Confirm your order</p>
      <p className="mt-1 text-sm leading-6 text-mist">
        This Cash on Delivery order needs confirmation. We sent a six-digit code to {email}. Enter it below.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          aria-label="Verification code"
          placeholder="6-digit code"
          className="min-w-0 flex-1 border border-onyx/25 bg-transparent px-3 py-2.5 text-sm tracking-[0.3em]"
        />
        <button
          type="button"
          disabled={busy || code.length !== 6}
          onClick={() => send("verify")}
          className="bg-onyx px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-40"
        >
          {busy ? "Checking…" : "Confirm order"}
        </button>
      </div>
      <button type="button" disabled={busy} onClick={() => send("resend")} className="mt-3 text-xs text-mist underline disabled:opacity-40">
        Resend code
      </button>
      {message && <p className="mt-3 text-xs text-mist">{message}</p>}
      {error && <p role="alert" className="mt-3 text-xs text-red-600">{error}</p>}
    </div>
  );
}
