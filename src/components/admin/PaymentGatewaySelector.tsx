"use client";

import { useState } from "react";
import Link from "next/link";
import type { GatewayCard, GatewayOverview } from "@/lib/payments/gateway-admin";

type Choice = "RAZORPAY" | null;
type Connection = Record<string, { connected: boolean | null; detail: string }>;

const NAME: Record<string, string> = { RAZORPAY: "Razorpay" };
const TAGLINE: Record<string, string> = {
  RAZORPAY: "Cards, UPI, net banking and wallets via Razorpay Checkout.",
};

function when(value: string | null) {
  if (!value) return "Never";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function Pill({ tone, children }: { tone: "ok" | "warn" | "off" | "gold"; children: React.ReactNode }) {
  const tones = {
    ok: "border-emerald-500/40 bg-emerald-500/10 text-emerald-800",
    warn: "border-amber-500/40 bg-amber-500/10 text-amber-800",
    off: "border-black/15 bg-black/5 text-[#5C5C5C]",
    gold: "border-[#0A0A0A]/60 bg-[#0A0A0A]/15 text-[#0A0A0A]",
  } as const;
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] ${tones[tone]}`}>{children}</span>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-black/5 py-2.5 text-xs">
      <span className="text-[#8A8A8A]">{label}</span>
      <span className="text-right text-[#0A0A0A]">{children}</span>
    </div>
  );
}

function GatewayTile({ card, selected, saved, canSwitch, connection, onSelect }: {
  card: GatewayCard; selected: boolean; saved: boolean; canSwitch: boolean;
  connection?: { connected: boolean | null; detail: string }; onSelect: () => void;
}) {
  const selectable = canSwitch && card.ready;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={!selectable}
      onClick={onSelect}
      className={`group relative flex h-full flex-col border p-6 text-left transition ${
        selected ? "border-[#0A0A0A] bg-gradient-to-b from-[#0A0A0A]/12 to-transparent shadow-[0_0_0_1px_rgba(185,154,104,0.35)]" : "border-[#0A0A0A]/20 bg-[#FFFFFF] hover:border-[#0A0A0A]/40"
      } ${selectable ? "cursor-pointer" : "cursor-not-allowed"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#0A0A0A]">Online gateway</p>
          <h2 className="mt-2 font-display text-3xl text-[#0A0A0A]">{NAME[card.id]}</h2>
        </div>
        <span aria-hidden="true" className={`mt-1 flex h-5 w-5 items-center justify-center rounded-full border ${selected ? "border-[#0A0A0A]" : "border-black/25"}`}>
          {selected && <span className="h-2.5 w-2.5 rounded-full bg-[#0A0A0A]" />}
        </span>
      </div>
      <p className="mt-3 text-xs leading-5 text-[#5C5C5C]">{TAGLINE[card.id]}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        {saved ? <Pill tone="gold">● Active</Pill> : <Pill tone="off">Inactive</Pill>}
        {card.mode === "LIVE" ? <Pill tone="warn">Live mode</Pill> : card.mode === "TEST" ? <Pill tone="ok">Test mode</Pill> : <Pill tone="off">Mode unknown</Pill>}
      </div>

      <div className="mt-5 flex-1">
        <Row label="Configuration">{card.configured ? <span className="text-emerald-800">Complete</span> : <span className="text-amber-800">Missing {card.missing.length} item{card.missing.length === 1 ? "" : "s"}</span>}</Row>
        <Row label="Launch flag">{card.launchFlag ? <span className="text-emerald-800">Enabled</span> : <span className="text-amber-800">RAZORPAY_ENABLED ≠ true</span>}</Row>
        <Row label="Webhook secret">{card.webhookConfigured ? <span className="text-emerald-800">Set</span> : <span className="text-amber-800">Not set</span>}</Row>
        <Row label="Connection">
          {!connection ? <span className="text-[#8A8A8A]">Not tested</span> : connection.connected === true ? <span className="text-emerald-800">Reachable</span> : connection.connected === false ? <span className="text-red-800">Failed</span> : <span className="text-[#8A8A8A]">Credentials missing</span>}
        </Row>
        <Row label="Last successful payment">{when(card.lastSuccessAt)}</Row>
        <Row label="Captured payments">{card.capturedCount.toLocaleString("en-IN")}</Row>
      </div>

      {connection?.detail && <p className="mt-3 text-[11px] leading-5 text-[#8A8A8A]">{connection.detail}</p>}
      {!card.configured && card.missing.length > 0 && (
        <p className="mt-3 border-t border-black/5 pt-3 text-[11px] leading-5 text-amber-800/80">Server .env needs: {card.missing.join(", ")}</p>
      )}
    </button>
  );
}

export default function PaymentGatewaySelector({ initial, canSwitch }: { initial: GatewayOverview; canSwitch: boolean }) {
  const [overview, setOverview] = useState(initial);
  const [choice, setChoice] = useState<Choice>(initial.active);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [connection, setConnection] = useState<Connection>({});
  const [toast, setToast] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const dirty = choice !== overview.active;

  async function save() {
    setBusy(true);
    setToast(null);
    try {
      const response = await fetch("/api/admin/payment-gateway", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ activeGateway: choice, confirm: true, note: note.trim() || undefined }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || "The gateway could not be changed.");
      setOverview(data as GatewayOverview);
      setChoice((data as GatewayOverview).active);
      setToast({ tone: "ok", text: choice ? `${NAME[choice]} now processes all new online payments.` : "Online payments are now switched off. COD is unaffected." });
      setConfirming(false);
      setNote("");
    } catch (error) {
      setToast({ tone: "error", text: error instanceof Error ? error.message : "The gateway could not be changed." });
    } finally {
      setBusy(false);
    }
  }

  async function testConnection() {
    setTesting(true);
    setToast(null);
    try {
      const response = await fetch("/api/admin/payment-gateway?probe=1", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || "Connection test failed.");
      setConnection(data.connection ?? {});
    } catch (error) {
      setToast({ tone: "error", text: error instanceof Error ? error.message : "Connection test failed." });
    } finally {
      setTesting(false);
    }
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-[#0A0A0A]/20 pb-7">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#0A0A0A]">Settings · Payments</p>
          <h1 className="mt-2 font-display text-4xl text-[#0A0A0A] sm:text-5xl">Payment gateway</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#5C5C5C]">
            Choose the single gateway that processes every new online payment. Customers cannot change it. Cash on Delivery is controlled separately by PIN code and is never affected.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={testConnection} disabled={testing} className="border border-[#0A0A0A]/40 px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10 disabled:opacity-50">
            {testing ? "Testing…" : "Test connections"}
          </button>
          <Link href="/admin/payments" className="border border-black/15 px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[#0A0A0A] transition hover:bg-black/5">Payment monitoring →</Link>
        </div>
      </header>

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${choice === null ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{choice === null ? "Online payments are switched OFF. Only Cash on Delivery is accepted." : `Online payments run through ${NAME[choice]}`}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · gateway</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Gateway brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">{overview.cards.length} gateways available · {overview.audit.length} gateway changes recorded · cash on delivery is controlled separately by PIN code.</p>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#8A8A8A]">Active online gateway</p>
          <p className="mt-2 font-display text-2xl text-[#0A0A0A]">{overview.active ? NAME[overview.active] : "Online payments off"}</p>
          {!overview.savedExplicitly && <p className="mt-1 text-[11px] text-[#8A8A8A]">Default from RAZORPAY_ENABLED; save once to lock in your choice.</p>}
        </div>
        <div className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#8A8A8A]">Last changed</p>
          <p className="mt-2 text-sm text-[#0A0A0A]">{when(overview.updatedAt)}</p>
          <p className="mt-1 text-[11px] text-[#8A8A8A]">{overview.updatedBy ? `by ${overview.updatedBy}` : "No change recorded"}</p>
        </div>
        <div className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#8A8A8A]">Cash on Delivery</p>
          <p className="mt-2 text-sm text-[#0A0A0A]">Independent</p>
          <p className="mt-1 text-[11px] text-[#8A8A8A]">Managed in <Link className="underline" href="/admin/store-settings">Delivery &amp; policies</Link>.</p>
        </div>
      </section>

      {!canSwitch && (
        <p className="border border-amber-500/30 bg-amber-500/5 p-4 text-xs text-amber-800">View only. Only the Super Admin can change the active payment gateway.</p>
      )}

      <section role="radiogroup" aria-label="Online payment gateway" className="grid gap-5 lg:grid-cols-2">
        {overview.cards.map((card) => (
          <GatewayTile
            key={card.id}
            card={card}
            selected={choice === card.id}
            saved={overview.active === card.id}
            canSwitch={canSwitch}
            connection={connection[card.id]}
            onSelect={() => setChoice(card.id)}
          />
        ))}
      </section>

      {canSwitch && (
        <section className="flex flex-wrap items-center justify-between gap-4 border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
          <label className="flex items-center gap-3 text-xs text-[#5C5C5C]">
            <input type="radio" name="gateway-off" checked={choice === null} onChange={() => setChoice(null)} className="accent-[#0A0A0A]" />
            Switch online payments off (COD only)
          </label>
          <div className="flex items-center gap-3">
            {dirty && <span className="text-[11px] text-[#0A0A0A]">Unsaved change</span>}
            <button type="button" disabled={!dirty || busy} onClick={() => setConfirming(true)} className="bg-[#0A0A0A] px-7 py-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFFFFF] transition hover:bg-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-40">
              Save changes
            </button>
          </div>
        </section>
      )}

      {toast && (
        <div role="status" className={`border p-4 text-sm ${toast.tone === "ok" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800" : "border-red-500/40 bg-red-500/10 text-red-800"}`}>{toast.text}</div>
      )}

      <section className="border border-black/10">
        <div className="border-b border-black/10 bg-[#F5F5F5] px-5 py-3">
          <h2 className="text-[10px] uppercase tracking-[0.22em] text-[#0A0A0A]">Gateway switching history</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-[10px] uppercase tracking-[0.16em] text-[#8A8A8A]"><tr><th className="px-5 py-3">Sr. No.</th><th className="px-5 py-3">When</th><th className="px-5 py-3">By</th><th className="px-5 py-3">From</th><th className="px-5 py-3">To</th><th className="px-5 py-3">Note</th></tr></thead>
            <tbody>
              {overview.audit.map((row, index) => (
                <tr key={row.id} className="border-t border-black/5 text-[#0A0A0A]"><td className="px-5 py-3 tabular-nums text-[#5C5C5C]">{index + 1}</td><td className="px-5 py-3">{when(row.at)}</td><td className="px-5 py-3">{row.actor}</td><td className="px-5 py-3">{row.from}</td><td className="px-5 py-3 text-[#0A0A0A]">{row.to}</td><td className="px-5 py-3 text-[#5C5C5C]">{row.note || "—"}</td></tr>
              ))}
              {!overview.audit.length && <tr><td colSpan={6} className="px-5 py-8 text-center text-[#8A8A8A]">No gateway changes recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="gw-confirm-title">
          <div className="w-full max-w-lg border border-[#0A0A0A]/40 bg-[#EFEFEF] p-7 shadow-2xl">
            <p className="text-[10px] uppercase tracking-[0.28em] text-[#0A0A0A]">Confirm change</p>
            <h2 id="gw-confirm-title" className="mt-3 font-display text-3xl text-[#0A0A0A]">
              {choice ? `Switch to ${NAME[choice]}?` : "Switch online payments off?"}
            </h2>
            <ul className="mt-4 space-y-2 text-sm leading-6 text-[#5C5C5C]">
              <li>• From now on, every new online payment goes through <strong className="text-[#0A0A0A]">{choice ? NAME[choice] : "no gateway (COD only)"}</strong>.</li>
              <li>• {overview.active ? NAME[overview.active] : "The previous setting"} will not receive new payment requests.</li>
              <li>• Payments already started keep their original gateway and are still verified and reconciled.</li>
              <li>• Cash on Delivery is not affected. This change is recorded in the audit log.</li>
            </ul>
            <label className="mt-5 block text-[10px] uppercase tracking-[0.2em] text-[#8A8A8A]">Reason (optional)
              <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className="mt-2 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2.5 text-sm normal-case tracking-normal text-white" placeholder="e.g. Scheduled maintenance" />
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="border border-black/15 px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[#0A0A0A]">Cancel</button>
              <button type="button" onClick={save} disabled={busy} className="bg-[#0A0A0A] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFFFFF] hover:bg-[#0A0A0A] disabled:opacity-50">{busy ? "Saving…" : "Confirm switch"}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
