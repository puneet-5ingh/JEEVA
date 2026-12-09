"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Result = { type: string; title: string; detail: string; status: string; href: string };

export default function OwnerGlobalSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (query.trim().length < 2) { setResults([]); setError(""); setBusy(false); return; }
    timer.current = setTimeout(async () => {
      setBusy(true);
      try {
        const response = await fetch(`/api/admin/global-search?q=${encodeURIComponent(query.trim())}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Search failed.");
        setResults(Array.isArray(data.results) ? data.results : []);
        setError("");
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Search failed.");
      } finally { setBusy(false); }
    }, 250);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [query]);

  return <div className="mx-4 mb-4">
    <label htmlFor="owner-global-search" className="mb-2 block text-[9px] font-semibold uppercase tracking-[0.2em] text-[#887B67]">Global dashboard search</label>
    <input id="owner-global-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Order, product, customer, supplier…" className="w-full border border-[#B99A68]/30 bg-black px-3 py-2.5 text-xs text-[#F5F0E7] outline-none placeholder:text-[#716B62] focus:border-[#B99A68]" />
    {query.trim().length >= 2 && <div className="mt-1 max-h-72 overflow-y-auto border border-white/10 bg-[#111110]">
      {busy && <p className="px-3 py-2 text-[10px] text-[#A7A198]">Searching…</p>}
      {error && <p className="px-3 py-2 text-[10px] text-rose-300">{error}</p>}
      {!busy && !error && results.length === 0 && <p className="px-3 py-2 text-[10px] text-[#A7A198]">No matching records.</p>}
      {results.map((item, index) => <Link key={item.type + item.href + index} href={item.href} onClick={() => setQuery("")} className="block border-b border-white/5 px-3 py-2 hover:bg-white/5">
        <span className="flex items-center justify-between gap-2"><span className="text-[9px] uppercase tracking-wider text-[#B99A68]">{item.type}</span><span className="text-[9px] text-[#887B67]">{item.status.replaceAll("_", " ")}</span></span>
        <span className="mt-1 block truncate text-xs text-[#F5F0E7]">{item.title}</span>
        <span className="block truncate text-[10px] text-[#887B67]">{item.detail}</span>
      </Link>)}
    </div>}
  </div>;
}
