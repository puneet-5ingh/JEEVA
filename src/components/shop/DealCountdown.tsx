"use client";

import { useEffect, useState } from "react";

/** Live countdown to the end of a deal. Shows nothing once the deal has ended. */
export default function DealCountdown({ endsAt, label }: { endsAt: string; label: string }) {
  const end = new Date(endsAt).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (now === null) return <p className="mt-3 inline-flex items-center gap-2 bg-[#8a1c1c] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white">{label}</p>;
  const left = Math.max(0, end - now);
  if (left === 0) return null;
  const h = Math.floor(left / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <p className="mt-3 inline-flex flex-wrap items-center gap-2 bg-[#8a1c1c] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white" role="timer" aria-live="off">
      <span>{label}</span>
      <span className="tabular-nums">Ends in {h >= 24 ? `${Math.floor(h / 24)}d ` : ""}{pad(h % 24)}:{pad(m)}:{pad(s)}</span>
    </p>
  );
}
