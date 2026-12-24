"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type Widget = { id: string; label: string };
const WIDGETS: Widget[] = [
  { id: "metrics", label: "Key metrics & right now" },
  { id: "orders", label: "Recent orders & action centre" },
  { id: "marketplace", label: "Marketplace & sellers" },
  { id: "trend", label: "14-day performance" },
  { id: "sales", label: "Sales & payments" },
  { id: "pro", label: "Funnel, operations & sources" },
  { id: "products", label: "Top products & categories" },
  { id: "insights", label: "Business signals & demand" },
  { id: "marketing", label: "Catalogue, marketing & system" },
  { id: "audit", label: "Audit & activity" },
];
type Preferences = { hidden: string[]; order: string[] };
type ContextValue = Preferences & { setHidden: (id: string, hidden: boolean) => void; move: (id: string, direction: -1 | 1) => void };
const DashboardContext = createContext<ContextValue | null>(null);
const DEFAULT_ORDER = WIDGETS.map((widget) => widget.id);
// v2: sections were reorganised; older saved layouts start from the new default once.
const STORAGE_KEY = "jeeva-owner-dashboard-layout-v2";

export function DashboardCustomizer({ children }: { children: ReactNode }) {
  const [hidden, setHiddenState] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>(DEFAULT_ORDER);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Preferences>;
        if (Array.isArray(parsed.hidden)) setHiddenState(parsed.hidden.filter((id): id is string => WIDGETS.some((widget) => widget.id === id)));
        if (Array.isArray(parsed.order)) {
          const valid = parsed.order.filter((id): id is string => DEFAULT_ORDER.includes(id));
          setOrder([...valid, ...DEFAULT_ORDER.filter((id) => !valid.includes(id))]);
        }
      }
    } catch {
      // Ignore unavailable or invalid browser storage and keep the default layout.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) {
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ hidden, order })); } catch { /* Storage is optional. */ }
    }
  }, [hidden, order, ready]);

  const value = useMemo<ContextValue>(() => ({
    hidden,
    order,
    setHidden: (id, value) => setHiddenState((current) => value ? [...new Set([...current, id])] : current.filter((item) => item !== id)),
    move: (id, direction) => setOrder((current) => {
      const index = current.indexOf(id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      const currentId = next[index];
      const targetId = next[target];
      if (!currentId || !targetId) return current;
      next[index] = targetId;
      next[target] = currentId;
      return next;
    }),
  }), [hidden, order]);

  return <DashboardContext.Provider value={value}>
    <details className="group border border-[#0A0A0A]/20 bg-[#FFFFFF] px-4 py-3">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">
        <span>Customize dashboard{hidden.length ? ` · ${hidden.length} hidden` : ""}</span>
        <span className="text-[#8A8A8A] group-open:rotate-180" aria-hidden="true">▾</span>
      </summary>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Personal workspace</p><p className="mt-1 text-xs text-[#5C5C5C]">Show, hide or reorder dashboard sections. Your layout is saved in this browser.</p></div>
        <button type="button" onClick={() => { setHiddenState([]); setOrder(DEFAULT_ORDER); }} className="border border-black/15 px-3 py-2 text-[10px] uppercase tracking-wider text-[#0A0A0A] hover:border-[#0A0A0A]">Reset layout</button>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {WIDGETS.map((widget) => {
          const index = order.indexOf(widget.id);
          return <div key={widget.id} className="flex items-center gap-2 border border-black/10 px-2 py-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-[11px] text-[#333333]"><input type="checkbox" checked={!hidden.includes(widget.id)} onChange={(event) => value.setHidden(widget.id, !event.target.checked)} className="accent-[#0A0A0A]"/><span className="truncate">{widget.label}</span></label>
            <button type="button" aria-label={`Move ${widget.label} up`} disabled={index === 0} onClick={() => value.move(widget.id, -1)} className="px-1 text-[#0A0A0A] disabled:opacity-25">↑</button>
            <button type="button" aria-label={`Move ${widget.label} down`} disabled={index === order.length - 1} onClick={() => value.move(widget.id, 1)} className="px-1 text-[#0A0A0A] disabled:opacity-25">↓</button>
          </div>;
        })}
      </div>
    </details>
    <div className="flex flex-col gap-8">{children}</div>
  </DashboardContext.Provider>;
}

export function DashboardWidget({ id, children }: { id: string; children: ReactNode }) {
  const preferences = useContext(DashboardContext);
  if (!preferences || preferences.hidden.includes(id)) return null;
  return <div style={{ order: preferences.order.indexOf(id) < 0 ? 999 : preferences.order.indexOf(id) }}>{children}</div>;
}
