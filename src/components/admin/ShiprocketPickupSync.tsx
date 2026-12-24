"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";

// Shiprocket pickup-location console. Each JEEVA pickup address is either linked to a Shiprocket
// pickup location (ready for booking) or needs setup. Owner-only actions run through owner APIs.

type Address = {
  id: string;
  label: string;
  contactName: string;
  city: string;
  state: string;
  pincode: string;
  isActive: boolean;
  isDefault: boolean;
  sellerId: string | null;
  shiprocketPickupLocation: string | null;
};

type LogEntry = { at: string; tone: "ok" | "warn" | "error"; text: string };

const stamp = () => new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

export default function ShiprocketPickupSync() {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  const push = useCallback((entry: Omit<LogEntry, "at">) => {
    setLog((current) => [{ ...entry, at: stamp() }, ...current].slice(0, 12));
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/pickup-addresses", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.addresses)) setAddresses((data.addresses as Address[]).filter((a) => Boolean(a.sellerId)));
    } finally {
      setLoading(false);
    }
  }, []);

  useAdminLive(load);
  useEffect(() => { void load(); }, [load]);

  const active = useMemo(() => addresses.filter((a) => a.isActive), [addresses]);
  const linked = active.filter((a) => a.shiprocketPickupLocation);
  const needsSetup = active.filter((a) => !a.shiprocketPickupLocation);

  async function checkShiprocket() {
    setBusy("check");
    try {
      const res = await fetch("/api/admin/shiprocket/pickup-sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) { push({ tone: "error", text: data.error ?? "Shiprocket check failed." }); return; }
      setCheckedAt(stamp());
      (data.linked as { label: string; location: string }[]).forEach((row) => push({ tone: "ok", text: `Linked ${row.label} to ${row.location}` }));
      if (data.alreadyLinked) push({ tone: "ok", text: "All active addresses are already linked." });
      (data.unmatched as { label: string; reason: string }[]).forEach((row) => push({ tone: "warn", text: `${row.label}: ${row.reason}` }));
      await load();
    } catch {
      push({ tone: "error", text: "Network error while checking Shiprocket." });
    } finally {
      setBusy(null);
    }
  }

  async function createFor(address: Address | null) {
    setBusy(address ? address.id : "create-all");
    try {
      const res = await fetch("/api/admin/shiprocket/pickup-create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(address ? { addressId: address.id } : {}),
      });
      const data = await res.json();
      if (!res.ok) { push({ tone: "error", text: data.error ?? "Could not create the pickup location." }); return; }
      (data.created as { label: string; location: string }[]).forEach((row) => push({ tone: "ok", text: `Created ${row.label} as ${row.location}` }));
      (data.failed as { label: string; reason: string }[]).forEach((row) => push({ tone: "warn", text: `${row.label}: ${row.reason}` }));
      if (data.considered === 0) push({ tone: "ok", text: "No addresses need a Shiprocket location." });
      await load();
    } catch {
      push({ tone: "error", text: "Network error while creating the pickup location." });
    } finally {
      setBusy(null);
    }
  }

  const tone = { ok: "text-emerald-800", warn: "text-amber-800", error: "text-rose-800" } as const;

  return (
    <section aria-label="Shiprocket pickup locations" className="mb-8 space-y-6 border border-[#0A0A0A]/20 bg-[#FFFFFF] p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Shiprocket integration</p>
          <h2 className="mt-2 font-display text-2xl text-[#0A0A0A]">Pickup locations</h2>
          <p className="mt-2 max-w-2xl text-sm text-[#5C5C5C]">Every active pickup address needs a Shiprocket location before parcels can be booked. Checking reads your Shiprocket account; creating writes to it. Nothing is booked here.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={checkShiprocket} disabled={busy !== null} className="border border-[#0A0A0A]/50 px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10 disabled:opacity-50">
            {busy === "check" ? "Checking…" : "Check Shiprocket"}
          </button>
          <button type="button" onClick={() => createFor(null)} disabled={busy !== null || needsSetup.length === 0} className="bg-[#0A0A0A] px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] text-[#FFFFFF] transition hover:bg-[#0A0A0A] disabled:opacity-40">
            {busy === "create-all" ? "Creating…" : `Create missing (${needsSetup.length})`}
          </button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Active addresses", String(active.length)],
          ["Ready for booking", String(linked.length)],
          ["Needs setup", String(needsSetup.length)],
          ["Last Shiprocket check", checkedAt ?? "Not yet"],
        ].map(([k, v]) => (
          <div key={k} className="border border-[#0A0A0A]/15 bg-black/30 p-4">
            <dt className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{k}</dt>
            <dd className="mt-2 font-display text-2xl tabular-nums text-[#0A0A0A]">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="overflow-x-auto">
        {loading ? (
          <p className="py-6 text-sm text-[#8A8A8A]">Loading addresses…</p>
        ) : active.length === 0 ? (
          <p className="py-6 text-sm text-[#8A8A8A]">No active pickup addresses yet. Add one below.</p>
        ) : (
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Pickup addresses and their Shiprocket status</caption>
            <thead className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">
              <tr>
                <th scope="col" className="pb-3 pr-4 font-normal">Address</th>
                <th scope="col" className="pb-3 pr-4 font-normal">Scope</th>
                <th scope="col" className="pb-3 pr-4 font-normal">Shiprocket location</th>
                <th scope="col" className="pb-3 pr-4 font-normal">Status</th>
                <th scope="col" className="pb-3 text-right font-normal">Action</th>
              </tr>
            </thead>
            <tbody>
              {active.map((address) => {
                const ready = !!address.shiprocketPickupLocation;
                return (
                  <tr key={address.id} className="border-t border-black/10 align-middle">
                    <td className="py-3 pr-4">
                      <p className="text-[#0A0A0A]">{address.label}{address.isDefault ? <span className="ml-2 text-[10px] uppercase tracking-wider text-[#0A0A0A]">Default</span> : null}</p>
                      <p className="text-xs text-[#5C5C5C]">{address.contactName} · {address.city}, {address.state} {address.pincode}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#5C5C5C]">{address.sellerId ? "Seller" : "Store"}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-[#5C5C5C]">{address.shiprocketPickupLocation ?? "—"}</td>
                    <td className="py-3 pr-4">
                      <span className={`inline-flex items-center gap-2 border px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] ${ready ? "border-emerald-400/40 text-emerald-800" : "border-amber-400/40 text-amber-800"}`}>
                        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${ready ? "bg-emerald-300" : "bg-amber-300"}`} />
                        {ready ? "Ready" : "Needs setup"}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      {!ready && (
                        <button type="button" onClick={() => createFor(address)} disabled={busy !== null} className="border border-[#0A0A0A]/50 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10 disabled:opacity-50">
                          {busy === address.id ? "Creating…" : "Create in Shiprocket"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div>
        <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Activity</p>
        {log.length === 0 ? (
          <p className="mt-2 text-sm text-[#8A8A8A]">No Shiprocket actions in this session yet.</p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-sm" aria-live="polite">
            {log.map((entry, i) => (
              <li key={`${entry.at}-${i}`} className={tone[entry.tone]}>
                <span className="mr-3 text-xs text-[#8A8A8A]">{entry.at}</span>{entry.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
