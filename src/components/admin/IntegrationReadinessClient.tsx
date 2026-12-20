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
  return <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
    <header><p className="text-xs uppercase tracking-[.2em] text-[#B99A68]">Owner control / Deployment</p><h1 className="mt-2 font-display text-4xl">Integration readiness</h1><p className="mt-2 max-w-3xl text-sm text-[#A7A198]">Verify that the server can authenticate with each provider. This check never sends customer messages, creates payments, books shipments or uploads files.</p></header>
    <div className="flex flex-wrap items-center gap-3"><button onClick={check} disabled={loading} className="bg-[#C7A46B] px-5 py-3 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-50">{loading ? "Checking providers…" : "Run connection checks"}</button>{result && <span className="text-xs text-[#A7A198]">Checked {new Date(result.checkedAt).toLocaleString("en-IN")}</span>}</div>
    {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 p-4 text-sm text-red-200">{error}</p>}
    <section className="grid gap-3 md:grid-cols-2">
      {["Razorpay","Resend","WhatsApp Cloud API","Shiprocket","Cloudinary"].map(name => {
        const item = result?.checks.find(x => x.provider === name);
        return <article key={name} className="border border-[#B99A68]/20 bg-[#111] p-5">
          <div className="flex items-center justify-between gap-3"><h2 className="font-display text-xl">{name}</h2><span className={"text-[10px] uppercase tracking-wider "+(!item ? "text-[#888]" : item.connected ? "text-emerald-300" : item.configured ? "text-red-300" : "text-amber-200")}>{!item ? "Not checked" : item.connected ? "Connected" : item.configured ? "Failed" : "Not configured"}</span></div>
          <p className="mt-3 text-sm text-[#A7A198]">{item?.detail || "Run a check to test server-side credentials."}</p>
        </article>;
      })}
    </section>
    {result && <p className="border border-white/10 p-4 text-xs leading-6 text-[#A7A198]">{result.note}</p>}
    <div className="border border-white/10 bg-[#111] p-5"><h2 className="font-display text-xl">Staging tests still required</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[#A7A198]"><li>Razorpay test checkout, verified webhook, captured payment and refund.</li><li>Resend verified sender domain, OTP inbox delivery, bounce/spam checks.</li><li>WhatsApp approved templates, customer opt-in and owner alert delivery.</li><li>Shiprocket serviceability, pickup, label, tracking, NDR and RTO on test shipment.</li><li>Cloudinary signed image/video upload, file limits and product image rendering.</li></ul></div>
  </main>;
}
