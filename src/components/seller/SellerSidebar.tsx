"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SellerNav from "@/components/seller/SellerNav";

const COLLAPSE_KEY = "seller_nav_collapsed";

// Desktop: a fixed sidebar that can shrink to icons. Mobile: a top bar that opens a full drawer.
export default function SellerSidebar({ sellerName, greeting, counts }: { sellerName: string; greeting: string; counts: Record<string, number> }) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setDrawerOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  function toggleCollapsed() {
    setCollapsed((current) => {
      localStorage.setItem(COLLAPSE_KEY, current ? "0" : "1");
      return !current;
    });
  }

  const brand = (
    <Link href="/seller" className="block rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]">
      <span className="font-display text-sm tracking-[0.22em] text-[#8A8A8A]">JEEVA</span>
      {!collapsed && <span className="mt-1 block text-[9px] uppercase tracking-[0.28em] text-[#0A0A0A]">Seller console</span>}
      {!collapsed && sellerName && (
        <span className="mt-5 block">
          <span className="block text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Your store · {greeting}</span>
          <span className="mt-2 block break-words font-display text-3xl leading-tight text-[#0A0A0A]">{sellerName}</span>
        </span>
      )}
    </Link>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="jeeva-liquid-sheet sticky top-0 z-30 flex items-center justify-between border-b border-[#0A0A0A]/10 px-4 py-3 lg:hidden">
        <Link href="/seller" className="font-display text-base tracking-[0.22em] text-[#0A0A0A]">JEEVA <span className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Seller</span></Link>
        <button type="button" aria-label="Open seller menu" aria-expanded={drawerOpen} aria-controls="seller-drawer" onClick={() => setDrawerOpen(true)}
          className="border border-[#0A0A0A]/40 px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-[#0A0A0A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]">Menu</button>
      </div>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Seller menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/70" onClick={() => setDrawerOpen(false)} />
          <aside id="seller-drawer" className="relative h-full w-[84%] max-w-[320px] overflow-y-auto border-r border-[#0A0A0A]/25 bg-[#EFEFEF] py-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 px-5 pb-4">
              {brand}
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu" className="border border-[#0A0A0A]/40 px-2 py-1 text-xs text-[#0A0A0A]">✕</button>
            </div>
            <SellerNav counts={counts} onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside aria-label="Seller sidebar" className={`jeeva-liquid-sheet hidden shrink-0 border-r border-[#0A0A0A]/10 transition-[width] duration-300 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto ${collapsed ? "lg:w-[76px]" : "lg:w-[264px]"}`}>
        <div className={`flex items-start justify-between gap-2 px-5 py-6 ${collapsed ? "flex-col items-center px-2" : ""}`}>
          {brand}
          <button type="button" onClick={toggleCollapsed} aria-expanded={!collapsed} aria-label={collapsed ? "Expand menu" : "Collapse menu"}
            className="border border-[#0A0A0A]/40 px-2 py-1 text-xs text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]">
            {collapsed ? "›" : "‹"}
          </button>
        </div>
        <SellerNav collapsed={collapsed} counts={counts} />
        {!collapsed && <p className="mt-auto px-6 pb-6 text-[10px] leading-5 text-[#8A8A8A]">Your sales, dispatch and stock only. Commission rates and bank details are not shown.</p>}
      </aside>
    </>
  );
}
