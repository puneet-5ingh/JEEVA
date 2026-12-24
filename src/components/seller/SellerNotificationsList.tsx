"use client";

import { useState } from "react";

type Item = { id: string; type: string; title: string; body: string; createdAt: string; read: boolean };

export default function SellerNotificationsList({ unread, initial }: { unread: number; initial: Item[] }) {
  const [items, setItems] = useState(initial);
  const [left, setLeft] = useState(unread);
  const [error, setError] = useState<string | null>(null);

  async function markAll() {
    setError(null);
    const res = await fetch("/api/seller/notifications", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "read-all" }) });
    if (!res.ok) { setError("Could not update. Please try again."); return; }
    setItems((list) => list.map((n) => ({ ...n, read: true })));
    setLeft(0);
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#5C5C5C]">{left} unread</p>
        <button type="button" onClick={markAll} disabled={left === 0}
          className="border border-[#0A0A0A]/40 px-3 py-1.5 text-xs text-[#0A0A0A] transition hover:bg-[#0A0A0A]/15 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]">
          Mark all as read
        </button>
      </div>
      {error && <p role="alert" className="mb-3 text-xs text-rose-800">{error}</p>}
      {items.length ? (
        <ul className="divide-y divide-black/10">
          {items.map((n) => (
            <li key={n.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
              <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-[#0A0A0A]"}`} />
              <div className="min-w-0">
                <p className={`text-sm ${n.read ? "text-[#5C5C5C]" : "text-[#0A0A0A]"}`}>{n.title}</p>
                <p className="mt-1 text-xs text-[#5C5C5C]">{n.body}</p>
                <p className="mt-1 text-[10px] uppercase tracking-wider text-[#8A8A8A]">{n.createdAt}{n.read ? "" : " · new"}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="py-8 text-center text-sm text-[#8A8A8A]">No notifications yet.</p>}
    </div>
  );
}
