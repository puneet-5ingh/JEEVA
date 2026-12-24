"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Member = { id: string; name: string; email: string; role: string; status: string };

const input = "mt-1 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const button = "border border-[#0A0A0A]/40 px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10 disabled:opacity-40";

export default function SellerTeamClient({ members }: { members: Member[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function send(url: string, method: "POST" | "PATCH", body: unknown) {
    setBusy(true);
    setMessage(null);
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMessage(data.error ?? "Something went wrong."); return; }
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <form
        className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5 grid gap-4 md:grid-cols-[1fr_180px_auto] md:items-end"
        aria-label="Invite team member"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          send("/api/seller/team", "POST", { email: String(f.get("email") ?? ""), role: String(f.get("role") ?? "STAFF") });
          e.currentTarget.reset();
        }}
      >
        <label className="text-xs text-[#5C5C5C]">Email of an existing JEEVA account<input name="email" type="email" required className={input} /></label>
        <label className="text-xs text-[#5C5C5C]">Role
          <select name="role" className={input}><option value="STAFF">Staff</option><option value="MANAGER">Manager</option><option value="VIEWER">Viewer</option></select>
        </label>
        <button type="submit" disabled={busy} className={button}>Send invite</button>
        {message ? <p role="status" className="text-xs text-[#0A0A0A] md:col-span-3">{message}</p> : null}
      </form>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5" aria-label="Team members">
        <p className="mb-4 text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Team</p>
        {members.length ? (
          <ul className="divide-y divide-black/10">
            {members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="text-[#0A0A0A]">{m.name || m.email}</p>
                  <p className="text-xs text-[#8A8A8A]">{m.email} · {m.status.toLowerCase()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <select aria-label={`Role for ${m.email}`} defaultValue={m.role} disabled={busy} onChange={(e) => send(`/api/seller/team/${m.id}`, "PATCH", { action: "role", role: e.target.value })} className="border border-[#0A0A0A]/25 bg-[#EFEFEF] px-2 py-2 text-xs text-[#0A0A0A]">
                    <option value="STAFF">Staff</option><option value="MANAGER">Manager</option><option value="VIEWER">Viewer</option>
                  </select>
                  <button className={button} disabled={busy} onClick={() => send(`/api/seller/team/${m.id}`, "PATCH", { action: "remove" })}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="py-6 text-center text-sm text-[#8A8A8A]">No team members yet.</p>}
      </section>
    </div>
  );
}
