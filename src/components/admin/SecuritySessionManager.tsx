"use client";

import { useState } from "react";

type SessionRow = {
  id: string;
  expires: string;
  user: { id: string; email: string; name: string | null; role: string; isActive: boolean };
};

export default function SecuritySessionManager({ initialSessions, currentSessionId }: { initialSessions: SessionRow[]; currentSessionId: string | null }) {
  const [sessions, setSessions] = useState(initialSessions);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function revoke(id: string) {
    if (id === currentSessionId || busy) return;
    if (!window.confirm("Revoke this admin session? The device will need to sign in again.")) return;
    setBusy(id); setMessage("");
    try {
      const response = await fetch("/api/admin/security/sessions/" + encodeURIComponent(id), { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to revoke session.");
      setSessions((items) => items.filter((item) => item.id !== id));
      setMessage("Session revoked. An audit event was recorded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to revoke session.");
    } finally { setBusy(null); }
  }

  return <section className="space-y-3">
    <div className="flex flex-wrap items-end justify-between gap-2"><div><h2 className="font-display text-2xl">Active admin sessions</h2><p className="mt-1 text-xs text-[#5C5C5C]">Only ADMIN and SUPER_ADMIN sessions are listed. Your current session cannot be revoked here.</p></div><span className="text-xs text-[#0A0A0A]">{sessions.length} sessions</span></div>
    {message && <p role="status" className="border border-black/10 bg-[#F5F5F5] p-3 text-xs text-[#0A0A0A]">{message}</p>}
    <div className="overflow-x-auto border border-black/10"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[#F5F5F5] text-[10px] uppercase text-[#0A0A0A]"><tr><th className="px-4 py-3">Admin</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Account</th><th className="px-4 py-3">Expires</th><th className="px-4 py-3">Action</th></tr></thead><tbody>{sessions.map((item) => <tr key={item.id} className="border-t border-black/10"><td className="px-4 py-3"><p>{item.user.name || "Admin"}</p><p className="text-xs text-[#5C5C5C]">{item.user.email}</p></td><td className="px-4 py-3 text-xs">{item.user.role}</td><td className="px-4 py-3 text-xs">{item.user.isActive ? "Active" : "Disabled"}</td><td className="px-4 py-3 text-xs">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.expires))}</td><td className="px-4 py-3">{item.id === currentSessionId ? <span className="text-[10px] text-emerald-800">Current session</span> : <button type="button" disabled={busy !== null} onClick={() => revoke(item.id)} className="border border-red-400/30 px-3 py-2 text-[10px] uppercase text-red-800 disabled:opacity-40">{busy === item.id ? "Revoking…" : "Revoke session"}</button>}</td></tr>)}{sessions.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-xs text-[#5C5C5C]">No active admin sessions found.</td></tr>}</tbody></table></div>
  </section>;
}
