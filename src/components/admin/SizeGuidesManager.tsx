"use client";

import { useCallback, useEffect, useState } from "react";
import { dangerBtn, ghostBtn, inputCls, labelCls, primaryBtn, sendJson } from "@/components/admin/admin-ui";

type Category = { id: string; name: string; isActive: boolean; parentId: string | null; guide: { title: string; unit: string; table: { columns: string[]; rows: string[][] } | null } | null };
type Draft = { categoryId: string; title: string; unit: "cm" | "inch"; columns: string[]; rows: string[][] };
const starter = (categoryId: string, name: string): Draft => ({ categoryId, title: `${name} size guide`, unit: "cm", columns: ["Size", "Chest", "Waist", "Length"], rows: [["S", "", "", ""], ["M", "", "", ""], ["L", "", "", ""], ["XL", "", "", ""]] });

export default function SizeGuidesManager() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => setCategories((await (await fetch("/api/admin/size-guides", { cache: "no-store" })).json()).categories ?? []), []);
  useEffect(() => { void load(); }, [load]);

  async function run(url: string, method: string, body?: unknown) {
    setBusy(true); setError("");
    const r = await sendJson(url, method, body);
    setBusy(false);
    if (!r.ok) { setError(r.error); return false; }
    await load(); return true;
  }
  const setCell = (r: number, c: number, value: string) => draft && setDraft({ ...draft, rows: draft.rows.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? value : cell)) : row)) });

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">{error}</p>}
      {draft && (
        <section className="space-y-4 border border-[#B99A68]/30 bg-[#111110] p-5">
          <h2 className="font-display text-2xl">Size guide · {categories.find((c) => c.id === draft.categoryId)?.name}</h2>
          <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
            <label className={labelCls}>Title<input className={inputCls} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
            <label className={labelCls}>Unit<select className={inputCls} value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as Draft["unit"] })}><option value="cm">cm</option><option value="inch">inch</option></select></label>
          </div>
          <div className="overflow-x-auto">
            <table className="text-sm">
              <thead><tr>{draft.columns.map((col, c) => <th key={c} className="p-1"><input value={col} onChange={(e) => setDraft({ ...draft, columns: draft.columns.map((x, j) => (j === c ? e.target.value : x)) })} className="w-28 border border-[#B99A68]/40 bg-[#17140F] px-2 py-1.5 text-xs font-semibold text-[#E7C990]" /></th>)}<th /></tr></thead>
              <tbody>{draft.rows.map((row, r) => <tr key={r}>{draft.columns.map((_, c) => <td key={c} className="p-1"><input value={row[c] ?? ""} onChange={(e) => setCell(r, c, e.target.value)} className="w-28 border border-white/10 bg-[#090909] px-2 py-1.5 text-xs text-[#F5F0E7]" /></td>)}<td><button type="button" className="px-2 text-red-300" aria-label="Remove row" onClick={() => setDraft({ ...draft, rows: draft.rows.filter((_, i) => i !== r) })}>✕</button></td></tr>)}</tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={ghostBtn} onClick={() => setDraft({ ...draft, rows: [...draft.rows, draft.columns.map(() => "")] })}>+ Row</button>
            <button type="button" className={ghostBtn} disabled={draft.columns.length >= 10} onClick={() => setDraft({ ...draft, columns: [...draft.columns, "New"], rows: draft.rows.map((row) => [...row, ""]) })}>+ Column</button>
            <button type="button" className={ghostBtn} disabled={draft.columns.length <= 2} onClick={() => setDraft({ ...draft, columns: draft.columns.slice(0, -1), rows: draft.rows.map((row) => row.slice(0, -1)) })}>− Last column</button>
          </div>
          <div className="flex gap-2">
            <button type="button" className={primaryBtn} disabled={busy} onClick={async () => { if (await run("/api/admin/size-guides", "PUT", draft)) setDraft(null); }}>Save size guide</button>
            <button type="button" className={ghostBtn} onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </section>
      )}
      <section className="border border-[#B99A68]/20 bg-[#111110] p-5">
        <p className="text-sm text-[#A7A198]">{categories.filter((c) => c.guide).length} of {categories.length} categories have a size guide. It shows on every product page in that category.</p>
        <table className="mt-4 w-full text-left text-sm">
          <thead className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]"><tr className="border-b border-[#B99A68]/20"><th className="py-2 pr-3 font-normal">Sr. No.</th><th className="py-2 pr-3 font-normal">Category</th><th className="py-2 pr-3 font-normal">Size guide</th><th className="py-2 font-normal">Actions</th></tr></thead>
          <tbody>{categories.map((c, i) => (
            <tr key={c.id} className="border-b border-white/5">
              <td className="py-2.5 pr-3 tabular-nums text-[#777168]">{i + 1}</td>
              <td className="py-2.5 pr-3">{c.parentId ? "— " : ""}{c.name}{!c.isActive && <span className="ml-2 text-[10px] text-[#777168]">hidden</span>}</td>
              <td className="py-2.5 pr-3 text-xs text-[#A7A198]">{c.guide ? `${c.guide.title} · ${c.guide.table?.rows.length ?? 0} sizes · ${c.guide.unit}` : "None"}</td>
              <td className="py-2.5"><div className="flex gap-1.5">
                <button type="button" className={ghostBtn} onClick={() => setDraft(c.guide?.table ? { categoryId: c.id, title: c.guide.title, unit: c.guide.unit === "inch" ? "inch" : "cm", columns: c.guide.table.columns, rows: c.guide.table.rows } : starter(c.id, c.name))}>{c.guide ? "Edit" : "Add"}</button>
                {c.guide && <button type="button" className={dangerBtn} disabled={busy} onClick={() => { if (window.confirm(`Remove the size guide for ${c.name}?`)) void run(`/api/admin/size-guides?categoryId=${c.id}`, "DELETE"); }}>Remove</button>}
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  );
}
