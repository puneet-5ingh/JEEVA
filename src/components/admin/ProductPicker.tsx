"use client";

import { useEffect, useState } from "react";

export type PickedProduct = { id: string; title: string; slug: string; status?: string; price: string; sellerCostPrice?: string | null; image?: string | null };

/** Search-and-add product list used by deals and collections. */
export default function ProductPicker({ value, onChange, renderExtra }: { value: PickedProduct[]; onChange: (next: PickedProduct[]) => void; renderExtra?: (product: PickedProduct) => React.ReactNode }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PickedProduct[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/admin/catalog-search?q=${encodeURIComponent(query.trim())}`, { cache: "no-store" });
        const result = await response.json();
        setResults(result.products ?? []);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const chosen = new Set(value.map((p) => p.id));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div>
        <label className="block text-[10px] uppercase tracking-[0.14em] text-[#5C5C5C]">Find products
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title, slug or SKU" className="mt-2 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]" />
        </label>
        <ul className="mt-2 max-h-72 divide-y divide-black/5 overflow-y-auto border border-black/10">
          {loading && <li className="p-3 text-xs text-[#8A8A8A]">Searching…</li>}
          {!loading && results.length === 0 && <li className="p-3 text-xs text-[#8A8A8A]">No products found.</li>}
          {results.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 p-2.5 text-xs">
              <span className="min-w-0"><span className="block truncate text-[#0A0A0A]">{p.title}</span><span className="text-[#8A8A8A]">₹{Number(p.price).toLocaleString("en-IN")} · {p.status?.toLowerCase().replace("_", " ")}</span></span>
              <button type="button" disabled={chosen.has(p.id)} onClick={() => onChange([...value, p])} className="shrink-0 border border-[#0A0A0A]/40 px-2.5 py-1 text-[11px] text-[#0A0A0A] disabled:opacity-30">{chosen.has(p.id) ? "Added" : "Add"}</button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="text-[10px] uppercase tracking-[0.14em] text-[#5C5C5C]">Selected ({value.length})</p>
        <ul className="mt-2 max-h-[21rem] divide-y divide-black/5 overflow-y-auto border border-black/10">
          {value.length === 0 && <li className="p-3 text-xs text-[#8A8A8A]">Nothing selected yet.</li>}
          {value.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 p-2.5 text-xs">
              <span className="min-w-0"><span className="block truncate text-[#0A0A0A]">{p.title}</span>{renderExtra?.(p)}</span>
              <button type="button" onClick={() => onChange(value.filter((x) => x.id !== p.id))} className="shrink-0 px-2 text-red-800 hover:text-red-800" aria-label={`Remove ${p.title}`}>✕</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
