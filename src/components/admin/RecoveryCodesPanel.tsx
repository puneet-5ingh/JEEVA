"use client";

import { useState } from "react";

/** Regenerate recovery codes (invalidates old ones). Requires a current authenticator code. */
export default function RecoveryCodesPanel() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);

  async function regenerate(event: React.FormEvent) {
    event.preventDefault();
    if (!window.confirm("Replace ALL existing recovery codes? Old codes will stop working.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/security/recovery-codes", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }),
      });
      const data = (await response.json().catch(() => ({}))) as { recoveryCodes?: string[]; error?: string };
      if (!response.ok || !data.recoveryCodes) throw new Error(data.error || "Could not regenerate codes.");
      setCodes(data.recoveryCodes);
      setCode("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not regenerate codes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border border-white/10 bg-[#111] p-5">
      <h2 className="font-display text-xl">Recovery codes</h2>
      {codes ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-amber-100">New codes. Shown only once. Old codes no longer work.</p>
          <ol className="grid grid-cols-2 gap-2 border border-[#B99A68]/30 bg-[#0d0d0d] p-4 font-mono text-sm sm:grid-cols-5">{codes.map((c) => <li key={c}>{c}</li>)}</ol>
          <button type="button" className="border border-[#B99A68]/50 px-3 py-2 text-xs text-[#E8D8BD]" onClick={() => void navigator.clipboard?.writeText(codes.join("\n"))}>Copy</button>
        </div>
      ) : (
        <form onSubmit={regenerate} className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-[10px] uppercase tracking-wider text-[#888]">
            Current authenticator code
            <input className="block w-40 border border-white/15 bg-[#090909] px-3 py-2 text-center tracking-[0.3em] text-white" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          </label>
          <button type="submit" disabled={busy || code.length !== 6} className="border border-[#B99A68]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#E8D8BD] disabled:opacity-40">{busy ? "Working…" : "Regenerate codes"}</button>
          {error && <p role="alert" className="w-full text-xs text-red-300">{error}</p>}
        </form>
      )}
    </section>
  );
}
