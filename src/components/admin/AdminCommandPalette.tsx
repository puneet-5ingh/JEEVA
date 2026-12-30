"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ADMIN_NAV_GROUPS } from "@/components/admin/AdminSidebar";
import { HUBS } from "@/components/admin/AdminHubNav";

type Item = { key: string; group: string; title: string; detail?: string; href: string };

// Extra words so pages are found by what owners type ("gst", "refund", "payout", ...).
const KEYWORDS: Record<string, string> = {
  "/admin/tax-report": "gst tax hsn invoice",
  "/admin/returns": "refund return rto",
  "/admin/finance": "money revenue payout cod",
  "/admin/payments": "razorpay upi card payment",
  "/admin/settlements": "seller payout settlement",
  "/admin/promotions": "offer coupon seller discount",
  "/admin/deals": "flash sale discount",
  "/admin/coupons": "discount code",
  "/admin/shipping": "courier shiprocket awb parcel",
  "/admin/store-settings": "pincode delivery policy",
  "/admin/moderation": "reviews reports",
  "/admin/questions": "q&a questions",
};

/** Owner quick search: Ctrl/⌘ + K opens it. Jump to any admin page, order, product, customer or seller. */
export default function AdminCommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [records, setRecords] = useState<Item[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setOpen((v) => !v); }
      if (event.key === "Escape") setOpen(false);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("jeeva:open-command-palette", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("jeeva:open-command-palette", onOpen); };
  }, []);

  useEffect(() => {
    if (open) { setQ(""); setRecords([]); setActive(0); window.setTimeout(() => inputRef.current?.focus(), 10); }
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (!open || term.length < 2) { setRecords([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/admin/global-search?q=${encodeURIComponent(term)}`, { signal: controller.signal, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { results?: { type: string; title: string; detail?: string; status?: string; href: string }[] } | null) => {
          setRecords((data?.results ?? []).map((r, i) => ({ key: `r${i}`, group: `${r.type}s`, title: r.title, detail: [r.detail, r.status?.replaceAll("_", " ").toLowerCase()].filter(Boolean).join(" · "), href: r.href })));
        })
        .catch(() => undefined);
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [q, open]);

  const pages = useMemo<Item[]>(() => {
    const term = q.trim().toLowerCase();
    const menu = ADMIN_NAV_GROUPS.flatMap((group) => group.links.map((link) => ({ key: link.href, group: "Pages", title: link.label, detail: group.title, href: link.href })));
    // Pages that live as tabs inside a hub are searchable too.
    const tabs = HUBS.flatMap((hub) => hub.tabs.map((tab) => ({ key: tab.href, group: "Pages", title: tab.label, detail: hub.title, href: tab.href })));
    const all = [...menu, ...tabs.filter((tab) => !menu.some((item) => item.href === tab.href))];
    if (!term) return all.slice(0, 8);
    return all.filter((item) => `${item.title} ${item.detail} ${KEYWORDS[item.href] ?? ""}`.toLowerCase().includes(term)).slice(0, 8);
  }, [q]);

  const items = [...pages, ...records];
  useEffect(() => { setActive(0); }, [q]);

  function choose(item: Item | undefined) {
    if (!item) return;
    setOpen(false);
    router.push(item.href);
  }

  if (!open) return null;
  let lastGroup = "";
  return (
    <div role="dialog" aria-modal="true" aria-label="Quick search" className="fixed inset-0 z-[120] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="w-full max-w-xl overflow-hidden border border-[#B99A68]/40 bg-[#0F0E0C] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]">
        <div className="flex items-center gap-3 border-b border-[#B99A68]/25 px-4">
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#B99A68]" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(items.length - 1, i + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
              if (e.key === "Enter") { e.preventDefault(); choose(items[active]); }
            }}
            placeholder="Go to a page, or search orders, products, customers, sellers…"
            aria-label="Quick search"
            className="h-14 min-w-0 flex-1 bg-transparent text-sm text-[#F5F0E7] outline-none placeholder:text-[#777168]"
          />
          <kbd className="border border-white/15 px-1.5 py-0.5 text-[10px] text-[#A7A198]">Esc</kbd>
        </div>
        <ul role="listbox" className="max-h-[55vh] overflow-y-auto py-2">
          {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-[#777168]">{q.trim().length >= 2 ? "No matches" : "Type to search"}</li>}
          {items.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <li key={item.key}>
                {header && <p className="px-4 pb-1 pt-3 text-[9px] uppercase tracking-[0.22em] text-[#B99A68]">{header}</p>}
                <button type="button" role="option" aria-selected={index === active} onMouseEnter={() => setActive(index)} onClick={() => choose(item)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left ${index === active ? "bg-[#B99A68]/15" : ""}`}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-[#F5F0E7]">{item.title}</span>
                    {item.detail && <span className="block truncate text-[11px] text-[#777168]">{item.detail}</span>}
                  </span>
                  {index === active && <span className="shrink-0 text-[10px] text-[#B99A68]">Enter ↵</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between border-t border-[#B99A68]/20 px-4 py-2 text-[10px] text-[#777168]">
          <span>↑ ↓ to move · Enter to open</span>
          <span>Ctrl / ⌘ + K</span>
        </div>
      </div>
    </div>
  );
}
