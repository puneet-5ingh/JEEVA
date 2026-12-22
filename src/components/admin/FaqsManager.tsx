"use client";

import { useCallback, useEffect, useState } from "react";
import { dangerBtn, ghostBtn, inputCls, labelCls, primaryBtn, sendJson } from "@/components/admin/admin-ui";

type Faq = { id: string; question: string; answer: string; sortOrder: number; isActive: boolean };
type Draft = { id?: string; question: string; answer: string; sortOrder: number; isActive: boolean };

export default function FaqsManager() {
  const [items, setItems] = useState<Faq[]>([]);
  const [draft, setDraft] = useState<Draft>({ question: "", answer: "", sortOrder: 0, isActive: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => setItems((await (await fetch("/api/admin/faqs", { cache: "no-store" })).json()).faqs ?? []), []);
  useEffect(() => { void load(); }, [load]);

  async function run(url: string, method: string, body?: unknown) {
    setBusy(true); setError("");
    const r = await sendJson(url, method, body);
    setBusy(false);
    if (!r.ok) { setError(r.error); return false; }
    await load(); return true;
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[26rem_1fr]">
      <section className="h-fit space-y-4 border border-[#B99A68]/25 bg-[#111110] p-5">
        <h2 className="font-display text-2xl">{draft.id ? "Edit question" : "New question"}</h2>
        <label className={labelCls}>Question<input className={inputCls} value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} placeholder="How long does delivery take?" /></label>
        <label className={labelCls}>Answer<textarea className={inputCls} rows={6} value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} /></label>
        <div className="flex items-center gap-5 text-sm text-[#D6CFC4]">
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#B99A68]" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />Show on Help page</label>
          <label className="flex items-center gap-2">Order<input type="number" min={0} className="w-20 border border-[#B99A68]/25 bg-[#090909] px-2 py-1" value={draft.sortOrder} onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) || 0 })} /></label>
        </div>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <div className="flex gap-2">
          <button type="button" className={primaryBtn} disabled={busy || draft.question.trim().length < 5 || draft.answer.trim().length < 5} onClick={async () => { const { id, ...body } = draft; if (await run(id ? `/api/admin/faqs/${id}` : "/api/admin/faqs", id ? "PATCH" : "POST", body)) setDraft({ question: "", answer: "", sortOrder: 0, isActive: true }); }}>{draft.id ? "Save changes" : "Add question"}</button>
          {draft.id && <button type="button" className={ghostBtn} onClick={() => setDraft({ question: "", answer: "", sortOrder: 0, isActive: true })}>Cancel</button>}
        </div>
      </section>
      <section className="space-y-3">
        <p className="text-sm text-[#A7A198]">{items.filter((f) => f.isActive).length} shown on the Help page · {items.length} in total</p>
        {items.length === 0 && <p className="text-sm text-[#777168]">No questions yet. The Help page keeps its built-in answers; these appear below them.</p>}
        {items.map((f, i) => (
          <article key={f.id} className="border border-[#B99A68]/20 bg-[#111110] p-4">
            <p className="text-sm text-[#F5F0E7]"><span className="mr-2 tabular-nums text-[#777168]">#{i + 1}</span>{f.question}{!f.isActive && <span className="ml-2 text-[10px] uppercase text-[#777168]">hidden</span>}</p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-[#A7A198]">{f.answer}</p>
            <div className="mt-3 flex gap-1.5">
              <button type="button" className={ghostBtn} onClick={() => setDraft({ id: f.id, question: f.question, answer: f.answer, sortOrder: f.sortOrder, isActive: f.isActive })}>Edit</button>
              <button type="button" className={dangerBtn} disabled={busy} onClick={() => { if (window.confirm("Delete this question?")) void run(`/api/admin/faqs/${f.id}`, "DELETE"); }}>Delete</button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
