"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { refreshDashboardData } from "@/app/admin/dashboard-actions";
import { DASHBOARD_REFRESHED } from "@/components/admin/DashboardLazySection";

export const DASHBOARD_REFRESH = "jeeva:dashboard-refresh";
import { useEffect, useState } from "react";

const AUTO_MS = 60000;

function clock() {
  return new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
}

/** Re-reads the live numbers. Optional auto-refresh every minute, only while the tab is visible. */
export default function DashboardRefresh() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState("");
  const [auto, setAuto] = useState(false);

  const searchParams = useSearchParams();

  /** Refresh only what is on screen: the top figures if visible, and any lower section that is visible. */
  async function refresh() {
    setBusy(true);
    const query = { range: searchParams.get("range") ?? undefined, from: searchParams.get("from") ?? undefined, to: searchParams.get("to") ?? undefined };
    await refreshDashboardData(query).catch(() => false);
    const onScreen = (id: string) => {
      const rect = document.getElementById(id)?.getBoundingClientRect();
      return Boolean(rect && rect.bottom > 0 && rect.top < window.innerHeight);
    };
    if (onScreen("dashboard-top") || onScreen("dashboard-metrics")) router.refresh();
    window.dispatchEvent(new Event(DASHBOARD_REFRESHED));
    window.setTimeout(() => {
      setBusy(false);
      setUpdated(clock());
    }, 700);
  }

  // The admin-wide one-minute auto refresh asks the dashboard to refresh this way instead of reloading it all.
  useEffect(() => {
    const onAsk = () => void refresh();
    window.addEventListener(DASHBOARD_REFRESH, onAsk);
    return () => window.removeEventListener(DASHBOARD_REFRESH, onAsk);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, AUTO_MS);
    return () => window.clearInterval(timer);
    // refresh is recreated each render but only needs the router, which is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${auto ? "animate-pulse bg-ok" : "bg-[#0A0A0A]"}`} />
        Live · Asia/Kolkata{updated ? ` · updated ${updated}` : ""}
      </span>
      <button
        type="button"
        onClick={refresh}
        disabled={busy}
        className="border border-[#0A0A0A]/40 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A] transition hover:border-[#0A0A0A] disabled:opacity-50"
      >
        {busy ? "Refreshing…" : "Refresh"}
      </button>
      <label className="flex cursor-pointer items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">
        <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} className="h-3.5 w-3.5 accent-[#0A0A0A]" />
        Auto every minute
      </label>
    </div>
  );
}
