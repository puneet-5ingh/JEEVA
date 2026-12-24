"use client";

import { useState } from "react";

export type CoverageRow = { pincode: string; city: string | null; state: string | null; isServiceable: boolean; codAvailable: boolean; etaDays: number | null; source: string; updatedAt: string };
export type Coverage = {
  enabled: boolean;
  configured: boolean;
  defaultPickup: string | null;
  pickupCount: number;
  liveServed: number;
  liveNotServed: number;
  manualServed: number;
  demandCount: number;
  demand: CoverageRow[];
  recent: CoverageRow[];
  overrides: CoverageRow[];
};
type TestResult = { serviceable: boolean; codAvailable: boolean; etaDays: number | null; city: string | null; state: string | null; source: "SHIPROCKET" | "LIST"; pickupPincode: string | null };

const input = "w-full border border-black/15 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const btn = "border border-[#0A0A0A]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] hover:bg-[#0A0A0A]/10 disabled:opacity-40";
const primary = "bg-[#0A0A0A] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FFFFFF] disabled:opacity-40";
const place = (r: { city: string | null; state: string | null }) => [r.city, r.state].filter(Boolean).join(", ") || "—";
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Delivery coverage: live Shiprocket status, a PIN tester, what customers asked for, and the owner's overrides. */
export default function DeliveryCoverage({ coverage, act, busy }: { coverage: Coverage; act: (body: Record<string, unknown>) => Promise<boolean>; busy: boolean }) {
  const [pin, setPin] = useState("");
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<{ pin: string; result?: TestResult; error?: string } | null>(null);
  const [overridePin, setOverridePin] = useState("");
  const live = coverage.enabled && coverage.configured;

  async function runTest(value: string) {
    if (!/^[1-9]\d{5}$/.test(value)) { setTest({ pin: value, error: "Enter a 6-digit PIN code." }); return; }
    setTesting(true);
    try {
      const response = await fetch("/api/admin/store-settings", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "testPin", pincode: value }) });
      const data = (await response.json().catch(() => ({}))) as { result?: TestResult; error?: string };
      setTest(response.ok && data.result ? { pin: value, result: data.result } : { pin: value, error: data.error || "Could not check right now." });
    } catch {
      setTest({ pin: value, error: "Could not check right now." });
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="space-y-5 border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl">Delivery coverage</h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5C5C5C]">
            {live
              ? "Shiprocket answers every PIN check live, on the product page and at checkout, from each product's own pickup address. You don't need to keep a PIN list."
              : "Live Shiprocket checks are off, so the store uses the backup PIN list below."}
          </p>
        </div>
        <span className={live ? "border border-ok/40 px-2 py-1 text-[10px] uppercase tracking-[0.14em] text-ok" : "border border-warn/40 px-2 py-1 text-[10px] uppercase tracking-[0.14em] text-warn"}>
          {live ? "Live · Shiprocket" : "Backup list"}
        </span>
      </div>

      {!live && (
        <div className="border border-warn/30 bg-warn-soft p-3 text-xs leading-5 text-[#333]">
          <p className="font-semibold text-warn">To switch on live checks</p>
          <ul className="mt-1 list-disc pl-4">
            {!coverage.configured && <li>Add the Shiprocket login to the server settings (<code>SHIPROCKET_EMAIL</code>, <code>SHIPROCKET_PASSWORD</code>).</li>}
            {!coverage.enabled && <li>Set <code>SHIPROCKET_LIVE_SERVICEABILITY=&quot;true&quot;</code> in the server settings and restart the store.</li>}
            <li>Make sure each pickup address is also registered in Shiprocket.</li>
          </ul>
        </div>
      )}

      {!coverage.defaultPickup && (
        <p className="border border-warn/30 bg-warn-soft p-3 text-xs text-[#333]">
          <span className="font-semibold text-warn">No main pickup address.</span> Products without their own pickup use the main one for live checks.{" "}
          <a href="/admin/shipping/pickup-addresses" className="underline underline-offset-2">Set a default pickup address</a>
        </p>
      )}

      <dl className="grid grid-cols-2 gap-px border border-black/10 bg-black/10 text-sm sm:grid-cols-4">
        {[
          { label: "Pickup addresses", value: coverage.pickupCount, note: coverage.defaultPickup ? `Main: ${coverage.defaultPickup}` : "No main pickup set", tone: coverage.pickupCount ? "" : "text-alert" },
          { label: "PINs Shiprocket serves", value: coverage.liveServed, note: "Checked by customers", tone: "text-ok" },
          { label: "PINs not served", value: coverage.liveNotServed, note: "No courier reaches", tone: coverage.liveNotServed ? "text-alert" : "" },
          { label: "Asked, not served", value: coverage.demandCount, note: "Customer demand", tone: coverage.demandCount ? "text-warn" : "" },
        ].map((s) => (
          <div key={s.label} className="bg-white p-3">
            <dt className="text-[10px] uppercase tracking-[0.14em] text-[#5C5C5C]">{s.label}</dt>
            <dd className={`mt-1 font-display text-2xl tabular-nums ${s.tone}`}>{s.value}</dd>
            <dd className="text-[11px] text-[#8A8A8A]">{s.note}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="border border-black/10 p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em]">Test a PIN</h3>
          <p className="mt-1 text-xs text-[#5C5C5C]">See exactly what a customer would see. Nothing is saved.</p>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void runTest(pin); }}>
            <input className={`${input} max-w-[180px] font-mono`} inputMode="numeric" maxLength={6} placeholder="e.g. 110001" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} />
            <button type="submit" className={primary} disabled={testing || pin.length !== 6}>{testing ? "Checking…" : "Check"}</button>
          </form>
          {test && (
            <div aria-live="polite" className="mt-3 text-sm">
              {test.error ? <p className="text-alert">{test.error}</p> : test.result && (
                <div className={`border p-3 ${test.result.serviceable ? "border-ok/30 bg-ok-soft" : "border-alert/30 bg-alert-soft"}`}>
                  <p className={`font-semibold ${test.result.serviceable ? "text-ok" : "text-alert"}`}>
                    {test.pin} · {test.result.serviceable ? "We deliver here" : "Not delivered"}
                  </p>
                  {test.result.serviceable && (
                    <p className="mt-1 text-xs text-[#333]">
                      {place(test.result)} · {test.result.etaDays ? `about ${test.result.etaDays} day${test.result.etaDays === 1 ? "" : "s"}` : "standard delivery time"} · {test.result.codAvailable ? "COD available" : "Prepaid only"}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-[#5C5C5C]">
                    {test.result.source === "SHIPROCKET" ? `Live from Shiprocket (from pickup ${test.result.pickupPincode}).` : "From the backup PIN list."}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border border-black/10 p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em]">Your overrides</h3>
          <p className="mt-1 text-xs text-[#5C5C5C]">These win over Shiprocket. Use them for areas with returns trouble or COD fraud.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input className={`${input} max-w-[150px] font-mono`} inputMode="numeric" maxLength={6} placeholder="PIN code" value={overridePin} onChange={(e) => setOverridePin(e.target.value.replace(/\D/g, "").slice(0, 6))} />
            <button type="button" className={btn} disabled={busy || overridePin.length !== 6} onClick={async () => { if (await act({ action: "override", pincode: overridePin, mode: "noCod" })) setOverridePin(""); }}>Prepaid only</button>
            <button type="button" className={`${btn} border-alert/50 text-alert`} disabled={busy || overridePin.length !== 6} onClick={async () => { if (await act({ action: "override", pincode: overridePin, mode: "block" })) setOverridePin(""); }}>Block</button>
          </div>
          <ul className="mt-3 divide-y divide-black/5 text-sm">
            {coverage.overrides.map((o) => (
              <li key={o.pincode} className="flex items-center justify-between gap-2 py-2">
                <span><span className="font-mono">{o.pincode}</span> <span className="text-xs text-[#8A8A8A]">{place(o)}</span></span>
                <span className="flex items-center gap-2">
                  <span className={o.source === "OWNER_BLOCKED" ? "border border-alert/40 px-1.5 py-0.5 text-[10px] uppercase text-alert" : "border border-warn/40 px-1.5 py-0.5 text-[10px] uppercase text-warn"}>{o.source === "OWNER_BLOCKED" ? "Blocked" : "Prepaid only"}</span>
                  <button type="button" className="text-[11px] underline underline-offset-2 disabled:opacity-40" disabled={busy} onClick={() => void act({ action: "override", pincode: o.pincode, mode: "clear" })}>Remove</button>
                </span>
              </li>
            ))}
            {coverage.overrides.length === 0 && <li className="py-2 text-xs text-[#8A8A8A]">No overrides. Every PIN follows Shiprocket.</li>}
          </ul>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="border border-black/10 p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em]">Customers asked, we don&apos;t serve</h3>
          <p className="mt-1 text-xs text-[#5C5C5C]">Areas to add with a new courier or pickup address.</p>
          <ul className="mt-3 divide-y divide-black/5 text-sm">
            {coverage.demand.map((d) => (
              <li key={d.pincode} className="flex items-center justify-between gap-2 py-2">
                <span className="font-mono">{d.pincode}</span>
                <span className="flex items-center gap-3 text-xs text-[#8A8A8A]">
                  {when(d.updatedAt)}
                  <button type="button" className="underline underline-offset-2" onClick={() => { setPin(d.pincode); void runTest(d.pincode); }}>Test</button>
                </span>
              </li>
            ))}
            {coverage.demand.length === 0 && <li className="py-2 text-xs text-[#8A8A8A]">No unserved requests yet.</li>}
          </ul>
        </div>

        <div className="border border-black/10 p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em]">Recent live checks · 30 days</h3>
          <ul className="mt-3 divide-y divide-black/5 text-sm">
            {coverage.recent.map((r) => (
              <li key={r.pincode} className="flex items-center justify-between gap-2 py-2">
                <span><span className="font-mono">{r.pincode}</span> <span className="text-xs text-[#8A8A8A]">{place(r)}</span></span>
                <span className="flex items-center gap-2 text-xs">
                  {r.isServiceable ? <span className="text-ok">{r.etaDays ? `${r.etaDays}d` : "Yes"}{r.codAvailable ? " · COD" : " · Prepaid"}</span> : <span className="text-alert">Not served</span>}
                </span>
              </li>
            ))}
            {coverage.recent.length === 0 && <li className="py-2 text-xs text-[#8A8A8A]">{live ? "No checks yet. They appear as customers check PINs." : "Appears once live checks are on."}</li>}
          </ul>
        </div>
      </div>
    </section>
  );
}
