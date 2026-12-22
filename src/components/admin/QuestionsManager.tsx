"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";

type Question = {
  id: string; question: string; answer: string | null; status: "OPEN" | "ANSWERED" | "HIDDEN"; askerName: string | null; createdAt: string; answeredAt: string | null;
  product: { id: string; title: string; slug: string }; seller: { name: string; businessName: string | null } | null;
};
const ghost = "border border-[#B99A68]/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#E8D8BD] hover:bg-[#B99A68]/10 disabled:opacity-40";
const primary = "bg-[#D9BD8D] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#090909] hover:bg-[#E8D8BD] disabled:opacity-40";
const when = (v: string) => new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const hoursSince = (v: string) => (Date.now() - new Date(v).getTime()) / 3_600_000;

export default function QuestionsManager() {
  const [status, setStatus] = useState<Question["status"]>("OPEN");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const result = await (await fetch(`/api/admin/questions?status=${status}`, { cache: "no-store" })).json();
    setQuestions(result.questions ?? []);
    setCounts(result.counts ?? {});
  }, [status]);
  useEffect(() => { void load(); }, [load]);
  useAdminLive(load);

  async function act(id: string, body: Record<string, unknown>) {
    setBusy(id);
    setError("");
    try {
      const response = await fetch(`/api/admin/questions/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not save.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-2" aria-label="Question status">
        {(["OPEN", "ANSWERED", "HIDDEN"] as const).map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)} aria-pressed={status === s} className={`border px-4 py-2 text-[10px] uppercase tracking-[0.18em] ${status === s ? "border-[#E7C990] bg-[#E7C990]/10 text-[#E7C990]" : "border-[#B99A68]/25 text-[#A7A198]"}`}>
            {s === "OPEN" ? "Unanswered" : s.toLowerCase()} ({counts[s] ?? 0})
          </button>
        ))}
      </nav>
      {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">{error}</p>}
      {questions.length === 0 ? <p className="text-sm text-[#A7A198]">No {status === "OPEN" ? "unanswered" : status.toLowerCase()} questions.</p> : questions.map((q, i) => {
        const late = q.status === "OPEN" && hoursSince(q.createdAt) > 48;
        return (
          <article key={q.id} className={`border bg-[#111110] p-4 ${late ? "border-amber-500/40" : "border-[#B99A68]/20"}`}>
            <p className="text-xs text-[#A7A198]"><span className="mr-2 tabular-nums text-[#777168]">#{i + 1}</span><Link href={`/products/${q.product.slug}`} target="_blank" className="text-[#E7C990] hover:underline">{q.product.title}</Link> · {q.seller ? q.seller.businessName || q.seller.name : "JEEVA store (you answer)"} · {when(q.createdAt)}{late ? " · waiting more than 48 hours" : ""}</p>
            <p className="mt-2 text-sm text-[#F5F0E7]">Q: {q.question}</p>
            <p className="text-[11px] text-[#777168]">Asked by {q.askerName || "a customer"}</p>
            {q.answer && <p className="mt-2 border-l-2 border-[#B99A68]/50 pl-3 text-sm text-[#D6CFC4]">A: {q.answer}</p>}
            {q.status !== "HIDDEN" && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input value={drafts[q.id] ?? ""} onChange={(e) => setDrafts((d) => ({ ...d, [q.id]: e.target.value }))} placeholder={q.answer ? "Edit the answer" : "Answer as JEEVA"} maxLength={1000} className="flex-1 border border-[#B99A68]/25 bg-[#090909] px-3 py-2 text-sm text-[#F5F0E7] outline-none" />
                <button type="button" className={primary} disabled={busy === q.id || (drafts[q.id] ?? "").trim().length < 2} onClick={() => act(q.id, { action: "answer", answer: drafts[q.id] })}>{q.answer ? "Update answer" : "Publish answer"}</button>
              </div>
            )}
            <div className="mt-2 flex gap-2">
              {q.status !== "HIDDEN" ? <button type="button" className="border border-red-500/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-red-300" disabled={busy === q.id} onClick={() => act(q.id, { action: "hide" })}>Hide</button>
                : <button type="button" className={ghost} disabled={busy === q.id} onClick={() => act(q.id, { action: "restore" })}>Restore</button>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
