"use client";

import { useRouter } from "next/navigation";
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

  function refresh() {
    setBusy(true);
    router.refresh();
    window.setTimeout(() => {
      setBusy(false);
      setUpdated(clock());
    }, 900);
  }

  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, AUTO_MS);
    return () => window.clearInterval(timer);
    // refresh is recreated each render but only needs the router, which is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${auto ? "animate-pulse bg-emerald-400" : "bg-[#B99A68]"}`} />
        Live · Asia/Kolkata{updated ? ` · updated ${updated}` : ""}
      </span>
      <button
        type="button"
        onClick={refresh}
        disabled={busy}
        className="border border-[#B99A68]/40 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-[#E7C990] transition hover:border-[#E7C990] disabled:opacity-50"
      >
        {busy ? "Refreshing…" : "Refresh"}
      </button>
      <label className="flex cursor-pointer items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">
        <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} className="h-3.5 w-3.5 accent-[#D4AF72]" />
        Auto every minute
      </label>
    </div>
  );
}
