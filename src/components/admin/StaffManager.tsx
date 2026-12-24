"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Role = { id: string; name: string; permissions: string[]; members: number };
type Staff = { id: string; name: string | null; email: string; roleId: string | null; active: boolean };

const input = "w-full border border-black/15 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const btn = "border border-[#0A0A0A]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] hover:bg-[#0A0A0A]/15 disabled:opacity-40";

export default function StaffManager({ roles, staff, catalogue }: { roles: Role[]; staff: Staff[]; catalogue: Record<string, string> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [roleForm, setRoleForm] = useState<{ roleId?: string; name: string; permissions: string[] }>({ name: "", permissions: [] });
  const [staffForm, setStaffForm] = useState({ name: "", email: "", roleId: "", password: "" });

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      const response = await fetch("/api/admin/staff", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "Action failed.");
      setMsg({ ok: true, text: data.message || "Done." });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Action failed." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const activeStaff = staff.filter((s) => s.active).length;
  const deactivatedStaff = staff.length - activeStaff;
  const unassigned = staff.filter((s) => !s.roleId).length;
  const needsAttention = roles.length === 0 || unassigned > 0;

  const toggle = (p: string) => setRoleForm((f) => ({ ...f, permissions: f.permissions.includes(p) ? f.permissions.filter((x) => x !== p) : [...f.permissions, p] }));

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <header>
        <p className="text-xs uppercase tracking-[.2em] text-[#0A0A0A]">Security</p>
        <h1 className="mt-2 font-display text-4xl">Staff & permissions</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#5C5C5C]">Staff sign in at the same admin login. They see only what their role allows. Finance, payouts, suppliers, products, Storefront Studio, integrations and staff management always stay owner-only, and staff never see supplier names, costs or commission.</p>
      </header>
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${needsAttention ? "border-amber-600/40 bg-[#FFFFFF] text-amber-800" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>
          {roles.length === 0
            ? "No roles yet. Create a role before adding staff."
            : unassigned > 0
              ? `${unassigned} staff account(s) have no role, so they can see nothing yet.`
              : "Every staff account has a role."}
        </span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · access</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Access brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          {roles.length} roles · {Object.keys(catalogue).length} permissions available · {activeStaff} active staff · {deactivatedStaff} deactivated · {unassigned} without a role.
        </p>
      </section>

      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-800" : "text-red-800"}`}>{msg.text}</p>}

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Roles</h2>
        <div className="mt-3 space-y-2">
          {roles.map((r, index) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-2 text-sm">
              <span><span className="mr-2 text-xs tabular-nums text-[#8A8A8A]">#{index + 1}</span>{r.name} <span className="text-xs text-[#8A8A8A]">· {r.members} staff · {r.permissions.length} permissions</span></span>
              <button type="button" className={btn} onClick={() => setRoleForm({ roleId: r.id, name: r.name, permissions: r.permissions.filter((p) => p in catalogue) })}>Edit</button>
            </div>
          ))}
          {roles.length === 0 && <p className="text-sm text-[#5C5C5C]">No roles yet. Create one below.</p>}
        </div>
        <div className="mt-4 border-t border-black/10 pt-4">
          <p className="text-xs uppercase tracking-wider text-[#0A0A0A]">{roleForm.roleId ? "Edit role" : "New role"}</p>
          <input className={`${input} mt-2 max-w-sm`} placeholder="Role name (e.g. Packer)" value={roleForm.name} onChange={(e) => setRoleForm((f) => ({ ...f, name: e.target.value }))} />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {Object.entries(catalogue).map(([key, label]) => (
              <label key={key} className="flex items-start gap-2 text-sm"><input type="checkbox" checked={roleForm.permissions.includes(key)} onChange={() => toggle(key)} className="mt-1" /><span>{label}<span className="block text-[10px] text-[#8A8A8A]">{key}</span></span></label>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" className={btn} disabled={busy || roleForm.name.trim().length < 2} onClick={async () => { if (await act({ action: "saveRole", ...roleForm })) setRoleForm({ name: "", permissions: [] }); }}>Save role</button>
            {roleForm.roleId && <button type="button" className={btn} onClick={() => setRoleForm({ name: "", permissions: [] })}>New instead</button>}
          </div>
        </div>
      </section>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Staff accounts</h2>
        <div className="mt-3 space-y-2">
          {staff.map((s, index) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-2 text-sm">
              <span><span className="mr-2 text-xs tabular-nums text-[#8A8A8A]">#{index + 1}</span>{s.name ?? s.email} <span className="text-xs text-[#8A8A8A]">· {s.email}{s.active ? "" : " · deactivated"}</span></span>
              <div className="flex flex-wrap gap-2">
                <select className={`${input} w-auto`} value={s.roleId ?? ""} disabled={busy} onChange={(e) => e.target.value && void act({ action: "assignRole", userId: s.id, roleId: e.target.value })}>
                  <option value="">No role</option>
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
                <button type="button" className={btn} disabled={busy} onClick={() => { if (window.confirm(s.active ? `Deactivate ${s.email}? They will be signed out.` : `Reactivate ${s.email}?`)) void act({ action: "setActive", userId: s.id, active: !s.active }); }}>{s.active ? "Deactivate" : "Activate"}</button>
              </div>
            </div>
          ))}
          {staff.length === 0 && <p className="text-sm text-[#5C5C5C]">No staff yet.</p>}
        </div>
        <div className="mt-4 grid gap-2 border-t border-black/10 pt-4 sm:grid-cols-4">
          <input className={input} placeholder="Name" value={staffForm.name} onChange={(e) => setStaffForm((f) => ({ ...f, name: e.target.value }))} />
          <input className={input} placeholder="Work email" value={staffForm.email} onChange={(e) => setStaffForm((f) => ({ ...f, email: e.target.value }))} />
          <select className={input} value={staffForm.roleId} onChange={(e) => setStaffForm((f) => ({ ...f, roleId: e.target.value }))}>
            <option value="">Role</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <input className={input} type="password" autoComplete="new-password" placeholder="Temporary password (12+)" value={staffForm.password} onChange={(e) => setStaffForm((f) => ({ ...f, password: e.target.value }))} />
        </div>
        <button type="button" className={`${btn} mt-3`} disabled={busy || !staffForm.roleId || staffForm.password.length < 12} onClick={async () => { if (await act({ action: "createStaff", ...staffForm })) setStaffForm({ name: "", email: "", roleId: "", password: "" }); }}>Create staff account</button>
      </section>
    </main>
  );
}
