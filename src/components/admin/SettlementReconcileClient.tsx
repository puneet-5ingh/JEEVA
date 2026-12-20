"use client";

import { useState } from "react";

type Finding = { code: string; severity: "HIGH" | "MEDIUM" | "LOW"; paymentId: string; orderNumber: string | null; detail: string };
type Result = { summary: { rows: number; matched: number; high: number; medium: number }; findings: Finding[]; parseErrors: string[] };

const field = "w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";

export default function SettlementReconcileClient() {
  const [file, setFile] = useState<File | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  async function run() {
    setError(""); setResult(null);
    if (!file || !from || !to) { setError("Choose a CSV file and the settlement period."); return; }
    setBusy(true);
    try {
      const csv = await file.text();
      const response = await fetch("/api/admin/settlements/reconcile", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ csv, periodFrom: new Date(from + "T00:00:00+05:30").toISOString(), periodTo: new Date(to + "T23:59:59+05:30").toISOString() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to reconcile this file.");
      setResult(data as Result);
    } catch (e) { setError(e instanceof Error ? e.message : "Network error."); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 border border-[#B99A68]/20 bg-[#111110] p-5 sm:grid-cols-4">
        <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#B99A68] sm:col-span-2">
          Settlement CSV (from the Razorpay dashboard)
          <input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={`${field} normal-case tracking-normal`} />
        </label>
        <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
          Period from
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${field} [color-scheme:dark]`} />
        </label>
        <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
          Period to
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${field} [color-scheme:dark]`} />
        </label>
        <div className="sm:col-span-4">
          <button type="button" disabled={busy} onClick={run} className="bg-[#C7A46B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#D9BD8D] disabled:opacity-40">
            {busy ? "Checking…" : "Check settlement"}
          </button>
          {error && <p role="alert" className="mt-3 border border-red-500/30 bg-red-950/20 px-3 py-2 text-xs text-red-300">{error}</p>}
        </div>
      </div>

      {result && (
        <div className="space-y-4">
          <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${result.summary.high ? "border-red-500/30 bg-red-950/20 text-red-200" : result.summary.medium ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
            <span>{result.summary.high ? `${result.summary.high} high-severity mismatches need review` : result.summary.medium ? `${result.summary.medium} medium-severity findings to check` : "Settlement agrees with the shop records"}</span>
            <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · settlement</span>
          </section>
          <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
            <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Settlement brief · this file</p>
            <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
              {result.summary.rows} rows read · {result.summary.matched} matched to the shop · {result.summary.high} high · {result.summary.medium} medium findings.
            </p>
          </section>
          {result.parseErrors.length > 0 && (
            <ul className="space-y-1 border border-[#B99A68]/20 bg-[#111110] p-4 text-xs text-[#E7C990]">
              {result.parseErrors.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          )}
          {result.findings.length === 0 ? (
            <p className="border border-[#B99A68]/20 bg-[#111110] p-5 text-sm text-[#8F887E]">No mismatches. The settlement agrees with the shop records.</p>
          ) : (
            <div className="overflow-x-auto border border-[#B99A68]/20">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-[#171512] text-[10px] uppercase tracking-wider text-[#B99A68]">
                  <tr><th className="px-4 py-3">Sr. No.</th><th className="px-4 py-3">Severity</th><th className="px-4 py-3">Check</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3">Order</th><th className="px-4 py-3">Detail</th></tr>
                </thead>
                <tbody>
                  {result.findings.map((f, i) => (
                    <tr key={i} className="border-t border-[#B99A68]/10 align-top">
                      <td className="px-4 py-3 tabular-nums text-[#A7A198]">{i + 1}</td>
                      <td className="px-4 py-3">{f.severity}</td>
                      <td className="px-4 py-3">{f.code.replaceAll("_", " ").toLowerCase()}</td>
                      <td className="px-4 py-3 font-mono text-xs">{f.paymentId}</td>
                      <td className="px-4 py-3">{f.orderNumber ?? "—"}</td>
                      <td className="px-4 py-3 text-[#C9BFAE]">{f.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
