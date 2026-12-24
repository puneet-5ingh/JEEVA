"use client";

import { useState } from "react";

const input = "w-full border border-black/15 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";

/** Change your own admin/staff password. */
export default function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next !== confirm) { setMsg({ ok: false, text: "New passwords do not match." }); return; }
    setBusy(true);
    setMsg(null);
    try {
      const response = await fetch("/api/admin/staff/password", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not change password.");
      setMsg({ ok: true, text: data.message || "Password changed." });
      setCurrent(""); setNext(""); setConfirm("");
    } catch (error) {
      setMsg({ ok: false, text: error instanceof Error ? error.message : "Could not change password." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="border border-black/10 bg-[#FFFFFF] p-5">
      <p className="text-xs uppercase tracking-wider text-[#0A0A0A]">Change your password</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <input className={input} type="password" autoComplete="current-password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        <input className={input} type="password" autoComplete="new-password" placeholder="New password (12+)" value={next} onChange={(e) => setNext(e.target.value)} minLength={12} required />
        <input className={input} type="password" autoComplete="new-password" placeholder="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={12} required />
      </div>
      <button type="submit" disabled={busy} className="mt-3 border border-[#0A0A0A]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] disabled:opacity-40">{busy ? "Saving…" : "Change password"}</button>
      {msg && <p role="status" className={`mt-2 text-xs ${msg.ok ? "text-emerald-800" : "text-red-800"}`}>{msg.text}</p>}
    </form>
  );
}
