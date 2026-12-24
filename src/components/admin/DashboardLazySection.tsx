"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { loadDashboardSection } from "@/app/admin/dashboard-actions";
import type { DashboardQuery } from "@/app/admin/dashboard-view";

export const DASHBOARD_REFRESHED = "jeeva:dashboard-refreshed";

/**
 * Loads one dashboard section only when it comes near the screen. After a refresh, a section that is on
 * screen reloads straight away; one that is off screen reloads the next time it is scrolled into view.
 */
export default function DashboardLazySection({ id, query }: { id: string; query: DashboardQuery }) {
  const ref = useRef<HTMLDivElement>(null);
  const [content, setContent] = useState<ReactNode>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const near = useRef(false);
  const stale = useRef(true);
  const busy = useRef(false);

  async function load() {
    if (busy.current) return;
    busy.current = true;
    stale.current = false;
    setState((s) => (s === "ready" ? s : "loading"));
    try {
      const node = await loadDashboardSection(id, query);
      setContent(node);
      setState("ready");
    } catch {
      stale.current = true;
      setState("error");
    } finally {
      busy.current = false;
    }
  }

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      near.current = Boolean(entry?.isIntersecting);
      if (near.current && stale.current) void load();
    }, { rootMargin: "300px 0px" });
    observer.observe(el);
    const onRefreshed = () => {
      stale.current = true;
      if (near.current) void load();
    };
    window.addEventListener(DASHBOARD_REFRESHED, onRefreshed);
    return () => { observer.disconnect(); window.removeEventListener(DASHBOARD_REFRESHED, onRefreshed); };
    // load reads the latest props through closure on each call; the observer is set up once per section.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, query.range, query.from, query.to]);

  return (
    <div ref={ref} data-dashboard-section={id} aria-busy={state === "loading"} className="min-h-[120px]">
      {state === "ready" ? content : state === "error" ? (
        <div className="rounded-[14px] border border-alert/30 bg-alert-soft p-5 text-sm text-alert">
          This section could not load. <button type="button" onClick={() => void load()} className="ml-2 underline underline-offset-4">Try again</button>
        </div>
      ) : (
        <div className="animate-pulse space-y-3 rounded-[14px] border border-[#0A0A0A]/10 bg-white p-5" aria-label="Loading section">
          <div className="h-3 w-40 rounded-full bg-black/[0.07]" />
          <div className="h-6 w-64 rounded-full bg-black/[0.07]" />
          <div className="grid gap-3 sm:grid-cols-3"><div className="h-20 rounded-[10px] bg-black/[0.05]" /><div className="h-20 rounded-[10px] bg-black/[0.05]" /><div className="h-20 rounded-[10px] bg-black/[0.05]" /></div>
        </div>
      )}
    </div>
  );
}
