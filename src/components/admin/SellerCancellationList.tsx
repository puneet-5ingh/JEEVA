"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";

type Item = { title: string; sku: string; quantity: number };
type Request = {
  id: string;
  status: string;
  requestedAt: string;
  reason: string | null;
  orderNumber: string;
  orderStatus: string;
  orderTotal: string;
  placedAt: string;
  sellerName: string;
  items: Item[];
};

const panel = "border border-[#B99A68]/20 bg-[#111110] p-5";
const button = "border border-[#B99A68]/50 px-3 py-1.5 text-xs text-[#E8D8BD] hover:bg-[#B99A68]/10 disabled:opacity-40";
const primary = "bg-[#B99A68] px-3 py-1.5 text-xs font-semibold text-[#111110] hover:bg-[#D9BD8D] disabled:opacity-40";
const input = "w-full border border-white/15 bg-[#0B0B0A] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const dateTime = (value: string) => new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function SellerCancellationList() {
  const [requests, setRequests] = useState<Request[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch("/api/admin/seller-cancellations", { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Requests could not be loaded.");
      setRequests(body.requests as Request[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Requests could not be loaded.");
    }
  }, []);

  useAdminLive(load);
  useEffect(() => {
    load();
  }, [load]);

  async function decide(request: Request, action: "approve" | "decline") {
    if (action === "approve") {
      const ok = window.confirm(`Cancel the whole order ${request.orderNumber}? This includes items from other sellers. Stock will be restored and the customer notified.`);
      if (!ok) return;
    }
    setBusyId(request.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/seller-cancellations/${request.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: notes[request.id]?.trim() || undefined }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Could not save this decision.");
      setNotice({ tone: "ok", text: body.message || "Saved." });
      await load();
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Could not save this decision." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className={`${panel} space-y-4`}>
      {notice && <p className={`text-sm ${notice.tone === "ok" ? "text-[#E8D8BD]" : "text-red-300"}`} role="status">{notice.text}</p>}
      {!requests && !error && <p className="text-sm text-[#9A9184]">Loading requests...</p>}
      {error && <p className="text-sm text-red-300">{error}</p>}
      {requests && requests.length === 0 && <p className="text-sm text-[#9A9184]">No open cancellation requests.</p>}

      {requests && requests.length > 0 && (
        <ul className="space-y-4">
          {requests.map((request) => {
            const busy = busyId === request.id;
            return (
              <li key={request.id} className="border border-white/10 bg-[#0B0B0A] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#F5F0E7]">Order {request.orderNumber}</p>
                    <p className="mt-0.5 text-xs text-[#9A9184]">
                      Seller: {request.sellerName} · Requested {dateTime(request.requestedAt)} · Order total ₹{request.orderTotal} · Order status {request.orderStatus.replace(/_/g, " ").toLowerCase()}
                    </p>
                  </div>
                  <span className="border border-[#B99A68]/40 px-2 py-1 text-[11px] text-[#E8D8BD]">Seller status: {request.status.replace(/_/g, " ").toLowerCase()}</span>
                </div>

                <p className="mt-3 border border-[#B99A68]/30 bg-[#B99A68]/10 px-3 py-2 text-xs text-[#E8D8BD]">
                  Reason: {request.reason || "No reason given"}
                </p>

                <ul className="mt-3 divide-y divide-white/5 text-sm">
                  {request.items.map((item, index) => (
                    <li key={`${item.sku}-${index}`} className="flex justify-between gap-3 py-2 text-[#F5F0E7]">
                      <span>{item.title}<span className="ml-2 text-xs text-[#9A9184]">{item.sku}</span></span>
                      <span className="text-[#E8D8BD]">x {item.quantity}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
                  <input
                    className={input}
                    value={notes[request.id] ?? ""}
                    maxLength={300}
                    placeholder="Note for this decision (optional)"
                    onChange={(event) => setNotes({ ...notes, [request.id]: event.target.value })}
                  />
                  <button type="button" className={button} disabled={busy} onClick={() => decide(request, "decline")}>
                    {busy ? "Saving..." : "Decline request"}
                  </button>
                  <button type="button" className={primary} disabled={busy} onClick={() => decide(request, "approve")}>
                    Approve and cancel order
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
