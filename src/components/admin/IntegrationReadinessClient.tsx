"use client";
import { useState } from "react";

type Check = { provider: string; configured: boolean; connected: boolean | null; detail: string };
type Result = { checkedAt: string; checks: Check[]; note: string };
export default function IntegrationReadinessClient() {
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function check() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/integrations/health", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to check integrations.");
      setResult(data as Result);
    } catch (e) { setError(e instanceof Error ? e.message : "Connection check failed."); }
    finally { setLoading(false); }
  }
  const providers = ["Razorpay", "Resend", "WhatsApp Cloud API", "Shiprocket", "Cloudinary"];
  const connectedCount = result?.checks.filter((c) => c.connected).length ?? 0;
  const configuredCount = result?.checks.filter((c) => c.configured).length ?? 0;
  const checkedCount = result?.checks.length ?? 0;
  const allConnected = Boolean(result) && checkedCount > 0 && connectedCount === checkedCount;
  return <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
    <header><p className="text-xs uppercase tracking-[.2em] text-[#0A0A0A]">Owner control / Deployment</p><h1 className="mt-2 font-display text-4xl">Integration readiness</h1><p className="mt-2 max-w-3xl text-sm text-[#5C5C5C]">Verify that the server can authenticate with each provider. This check never sends customer messages, creates payments, books shipments or uploads files.</p></header>
    <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${!result ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : allConnected ? "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800" : "border-amber-600/40 bg-[#FFFFFF] text-amber-800"}`}><span>{!result ? "Not checked yet. Run a check to test each provider's server-side credentials." : allConnected ? `All ${checkedCount} providers are connected.` : `${checkedCount - connectedCount} of ${checkedCount} providers need attention.`}</span><span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · readiness</span></section>
    <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4"><p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Readiness brief · live</p><p className="mt-2 text-sm leading-6 text-[#0A0A0A]">{providers.length} providers · {configuredCount} configured · {connectedCount} connected{result ? ` · last checked ${new Date(result.checkedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}` : " · not checked yet"}.</p></section>
    <div className="flex flex-wrap items-center gap-3"><button onClick={check} disabled={loading} className="bg-[#0A0A0A] px-5 py-3 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50">{loading ? "Checking providers…" : "Run connection checks"}</button>{result && <span className="text-xs text-[#5C5C5C]">Checked {new Date(result.checkedAt).toLocaleString("en-IN")}</span>}</div>
    {error && <p role="alert" className="border border-red-500/30 bg-red-50/20 p-4 text-sm text-red-800">{error}</p>}
    <section className="overflow-x-auto border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">
          <tr className="border-b border-[#0A0A0A]/20">
            <th className="py-3 pr-4 font-normal">Sr. No.</th>
            <th className="py-3 pr-4 font-normal">Provider</th>
            <th className="py-3 pr-4 font-normal">Status</th>
            <th className="py-3 font-normal">Detail</th>
          </tr>
        </thead>
        <tbody>
          {providers.map((name, index) => {
            const item = result?.checks.find(x => x.provider === name);
            return <tr key={name} className="border-b border-[#0A0A0A]/10 align-top">
              <td className="py-3 pr-4 tabular-nums text-xs text-[#8A8A8A]">{index + 1}</td>
              <td className="py-3 pr-4 font-display text-lg text-[#0A0A0A]">{name}</td>
              <td className="py-3 pr-4"><span className={"text-[10px] uppercase tracking-wider "+(!item ? "text-[#5C5C5C]" : item.connected ? "text-emerald-800" : item.connected === null && item.configured ? "text-amber-800" : item.configured ? "text-red-800" : "text-amber-800")}>{!item ? "Not checked" : item.connected ? "Connected" : item.connected === null && item.configured ? "Restricted key" : item.configured ? "Failed" : "Not configured"}</span></td>
              <td className="py-3 text-sm text-[#5C5C5C]">{item?.detail || (result ? "No result for this provider." : "—")}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </section>
    {result && <p className="border border-black/10 p-4 text-xs leading-6 text-[#5C5C5C]">{result.note}</p>}
    <div className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5"><h2 className="font-display text-xl">Staging tests still required</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[#5C5C5C]"><li>Razorpay test checkout, verified webhook, captured payment and refund.</li><li>Resend verified sender domain, OTP inbox delivery, bounce/spam checks.</li><li>WhatsApp approved templates, customer opt-in and owner alert delivery.</li><li>Shiprocket serviceability, pickup, label, tracking, NDR and RTO on test shipment.</li><li>Cloudinary signed image/video upload, file limits and product image rendering.</li></ul></div>
  </main>;
}
