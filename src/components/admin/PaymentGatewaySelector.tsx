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
    ok: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    warn: "border-amber-500/40 bg-amber-500/10 text-amber-200",
    off: "border-white/15 bg-white/5 text-[#A7A198]",
    gold: "border-[#B99A68]/60 bg-[#B99A68]/15 text-[#E7C990]",
  } as const;
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] ${tones[tone]}`}>{children}</span>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-white/5 py-2.5 text-xs">
      <span className="text-[#887B67]">{label}</span>
      <span className="text-right text-[#E8D8BD]">{children}</span>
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
        selected ? "border-[#B99A68] bg-gradient-to-b from-[#B99A68]/12 to-transparent shadow-[0_0_0_1px_rgba(185,154,104,0.35)]" : "border-[#B99A68]/20 bg-[#111110] hover:border-[#B99A68]/40"
      } ${selectable ? "cursor-pointer" : "cursor-not-allowed"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#B99A68]">Online gateway</p>
          <h2 className="mt-2 font-display text-3xl text-[#F5F0E7]">{NAME[card.id]}</h2>
        </div>
        <span aria-hidden="true" className={`mt-1 flex h-5 w-5 items-center justify-center rounded-full border ${selected ? "border-[#E7C990]" : "border-white/25"}`}>
          {selected && <span className="h-2.5 w-2.5 rounded-full bg-[#E7C990]" />}
        </span>
      </div>
      <p className="mt-3 text-xs leading-5 text-[#A7A198]">{TAGLINE[card.id]}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        {saved ? <Pill tone="gold">● Active</Pill> : <Pill tone="off">Inactive</Pill>}
        {card.mode === "LIVE" ? <Pill tone="warn">Live mode</Pill> : card.mode === "TEST" ? <Pill tone="ok">Test mode</Pill> : <Pill tone="off">Mode unknown</Pill>}
      </div>

      <div className="mt-5 flex-1">
        <Row label="Configuration">{card.configured ? <span className="text-emerald-300">Complete</span> : <span className="text-amber-200">Missing {card.missing.length} item{card.missing.length === 1 ? "" : "s"}</span>}</Row>
        <Row label="Launch flag">{card.launchFlag ? <span className="text-emerald-300">Enabled</span> : <span className="text-amber-200">RAZORPAY_ENABLED ≠ true</span>}</Row>
        <Row label="Webhook secret">{card.webhookConfigured ? <span className="text-emerald-300">Set</span> : <span className="text-amber-200">Not set</span>}</Row>
        <Row label="Connection">
          {!connection ? <span className="text-[#887B67]">Not tested</span> : connection.connected === true ? <span className="text-emerald-300">Reachable</span> : connection.connected === false ? <span className="text-red-300">Failed</span> : <span className="text-[#887B67]">Credentials missing</span>}
        </Row>
        <Row label="Last successful payment">{when(card.lastSuccessAt)}</Row>
        <Row label="Captured payments">{card.capturedCount.toLocaleString("en-IN")}</Row>
      </div>

      {connection?.detail && <p className="mt-3 text-[11px] leading-5 text-[#887B67]">{connection.detail}</p>}
      {!card.configured && card.missing.length > 0 && (
        <p className="mt-3 border-t border-white/5 pt-3 text-[11px] leading-5 text-amber-200/80">Server .env needs: {card.missing.join(", ")}</p>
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
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-[#B99A68]/20 pb-7">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#B99A68]">Settings · Payments</p>
          <h1 className="mt-2 font-display text-4xl text-[#F5F0E7] sm:text-5xl">Payment gateway</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#A7A198]">
            Choose the single gateway that processes every new online payment. Customers cannot change it. Cash on Delivery is controlled separately by PIN code and is never affected.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={testConnection} disabled={testing} className="border border-[#B99A68]/40 px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[#E7C990] transition hover:bg-[#B99A68]/10 disabled:opacity-50">
            {testing ? "Testing…" : "Test connections"}
          </button>
          <Link href="/admin/payments" className="border border-white/15 px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[#E8D8BD] transition hover:bg-white/5">Payment monitoring →</Link>
        </div>
      </header>

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${choice === null ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>{choice === null ? "Online payments are switched OFF. Only Cash on Delivery is accepted." : `Online payments run through ${NAME[choice]}`}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · gateway</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Gateway brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">{overview.cards.length} gateways available · {overview.audit.length} gateway changes recorded · cash on delivery is controlled separately by PIN code.</p>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="border border-[#B99A68]/20 bg-[#111110] p-5">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#887B67]">Active online gateway</p>
          <p className="mt-2 font-display text-2xl text-[#E7C990]">{overview.active ? NAME[overview.active] : "Online payments off"}</p>
          {!overview.savedExplicitly && <p className="mt-1 text-[11px] text-[#887B67]">Default from RAZORPAY_ENABLED; save once to lock in your choice.</p>}
        </div>
        <div className="border border-[#B99A68]/20 bg-[#111110] p-5">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#887B67]">Last changed</p>
          <p className="mt-2 text-sm text-[#E8D8BD]">{when(overview.updatedAt)}</p>
          <p className="mt-1 text-[11px] text-[#887B67]">{overview.updatedBy ? `by ${overview.updatedBy}` : "No change recorded"}</p>
        </div>
        <div className="border border-[#B99A68]/20 bg-[#111110] p-5">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#887B67]">Cash on Delivery</p>
          <p className="mt-2 text-sm text-[#E8D8BD]">Independent</p>
          <p className="mt-1 text-[11px] text-[#887B67]">Managed in <Link className="underline" href="/admin/store-settings">Delivery &amp; policies</Link>.</p>
        </div>
      </section>

      {!canSwitch && (
        <p className="border border-amber-500/30 bg-amber-500/5 p-4 text-xs text-amber-200">View only. Only the Super Admin can change the active payment gateway.</p>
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
        <section className="flex flex-wrap items-center justify-between gap-4 border border-[#B99A68]/20 bg-[#111110] p-5">
          <label className="flex items-center gap-3 text-xs text-[#A7A198]">
            <input type="radio" name="gateway-off" checked={choice === null} onChange={() => setChoice(null)} className="accent-[#B99A68]" />
            Switch online payments off (COD only)
          </label>
          <div className="flex items-center gap-3">
            {dirty && <span className="text-[11px] text-[#E7C990]">Unsaved change</span>}
            <button type="button" disabled={!dirty || busy} onClick={() => setConfirming(true)} className="bg-[#B99A68] px-7 py-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#0B0A08] transition hover:bg-[#E7C990] disabled:cursor-not-allowed disabled:opacity-40">
              Save changes
            </button>
          </div>
        </section>
      )}

      {toast && (
        <div role="status" className={`border p-4 text-sm ${toast.tone === "ok" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-red-500/40 bg-red-500/10 text-red-200"}`}>{toast.text}</div>
      )}

      <section className="border border-white/10">
        <div className="border-b border-white/10 bg-[#171512] px-5 py-3">
          <h2 className="text-[10px] uppercase tracking-[0.22em] text-[#B99A68]">Gateway switching history</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]"><tr><th className="px-5 py-3">Sr. No.</th><th className="px-5 py-3">When</th><th className="px-5 py-3">By</th><th className="px-5 py-3">From</th><th className="px-5 py-3">To</th><th className="px-5 py-3">Note</th></tr></thead>
            <tbody>
              {overview.audit.map((row, index) => (
                <tr key={row.id} className="border-t border-white/5 text-[#E8D8BD]"><td className="px-5 py-3 tabular-nums text-[#A7A198]">{index + 1}</td><td className="px-5 py-3">{when(row.at)}</td><td className="px-5 py-3">{row.actor}</td><td className="px-5 py-3">{row.from}</td><td className="px-5 py-3 text-[#E7C990]">{row.to}</td><td className="px-5 py-3 text-[#A7A198]">{row.note || "—"}</td></tr>
              ))}
              {!overview.audit.length && <tr><td colSpan={6} className="px-5 py-8 text-center text-[#887B67]">No gateway changes recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="gw-confirm-title">
          <div className="w-full max-w-lg border border-[#B99A68]/40 bg-[#0D0D0C] p-7 shadow-2xl">
            <p className="text-[10px] uppercase tracking-[0.28em] text-[#B99A68]">Confirm change</p>
            <h2 id="gw-confirm-title" className="mt-3 font-display text-3xl text-[#F5F0E7]">
              {choice ? `Switch to ${NAME[choice]}?` : "Switch online payments off?"}
            </h2>
            <ul className="mt-4 space-y-2 text-sm leading-6 text-[#A7A198]">
              <li>• From now on, every new online payment goes through <strong className="text-[#E7C990]">{choice ? NAME[choice] : "no gateway (COD only)"}</strong>.</li>
              <li>• {overview.active ? NAME[overview.active] : "The previous setting"} will not receive new payment requests.</li>
              <li>• Payments already started keep their original gateway and are still verified and reconciled.</li>
              <li>• Cash on Delivery is not affected. This change is recorded in the audit log.</li>
            </ul>
            <label className="mt-5 block text-[10px] uppercase tracking-[0.2em] text-[#887B67]">Reason (optional)
              <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className="mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm normal-case tracking-normal text-white" placeholder="e.g. Scheduled maintenance" />
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="border border-white/15 px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[#E8D8BD]">Cancel</button>
              <button type="button" onClick={save} disabled={busy} className="bg-[#B99A68] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#0B0A08] hover:bg-[#E7C990] disabled:opacity-50">{busy ? "Saving…" : "Confirm switch"}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
