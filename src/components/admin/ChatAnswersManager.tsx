"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ChatAnswer, UnansweredQuestion } from "@/lib/chat-answers";

const input = "w-full border border-black/15 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const btn = "border border-[#0A0A0A]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] hover:bg-[#0A0A0A]/10 disabled:opacity-40";
const primary = "bg-[#0A0A0A] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white disabled:opacity-40";
const label = "block text-[10px] uppercase tracking-wider text-[#5C5C5C]";
type Draft = { id?: string; questions: string; answer: string; answerHi: string; linkLabel: string; linkHref: string; enabled: boolean };
const empty: Draft = { questions: "", answer: "", answerHi: "", linkLabel: "", linkHref: "", enabled: true };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ChatAnswersManager({ answers, unanswered }: { answers: ChatAnswer[]; unanswered: UnansweredQuestion[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(empty);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testQ, setTestQ] = useState("");
  const [test, setTest] = useState<{ q: string; match: { id: string; answer: string; score: number } | null } | null>(null);
  const [filter, setFilter] = useState("");

  async function call(body: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      const response = await fetch("/api/admin/chat-answers", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string; match?: { id: string; answer: string; score: number } | null };
      if (!response.ok) throw new Error(data.error || "Could not save.");
      if (body.action !== "test") { setMsg({ ok: true, text: data.message || "Saved." }); router.refresh(); }
      return data;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save." });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const questions = draft.questions.split("\n").map((q) => q.trim()).filter(Boolean);
    const ok = await call({
      action: "save",
      ...(draft.id ? { id: draft.id } : {}),
      questions,
      answer: draft.answer,
      answerHi: draft.answerHi,
      link: draft.linkHref.trim() ? { label: draft.linkLabel, href: draft.linkHref } : null,
      enabled: draft.enabled,
    });
    if (ok) setDraft(empty);
  }

  const shown = answers.filter((a) => !filter.trim() || [...a.questions, a.answer].some((t) => t.toLowerCase().includes(filter.toLowerCase())));

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="space-y-6">
        <section className="border border-[#0A0A0A]/20 bg-white p-5">
          <h2 className="font-display text-xl">{draft.id ? "Edit answer" : "New answer"}</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <label className={label}>When a customer asks (one way per line)
              <textarea rows={6} className={`${input} mt-1`} value={draft.questions} onChange={(e) => setDraft({ ...draft, questions: e.target.value })} placeholder={"do you deliver on sunday\nsunday delivery\nravivar ko delivery hoti hai"} />
              <span className="mt-1 block normal-case tracking-normal text-[11px] text-[#8A8A8A]">Add a few wordings, in English or Hinglish. Small typos are understood.</span>
            </label>
            <div className="space-y-3">
              <label className={label}>Reply (English)
                <textarea rows={4} className={`${input} mt-1`} value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} placeholder="Yes, our couriers deliver on Sundays in most cities." />
              </label>
              <label className={label}>Reply (Hindi, optional)
                <textarea rows={2} className={`${input} mt-1`} value={draft.answerHi} onChange={(e) => setDraft({ ...draft, answerHi: e.target.value })} placeholder="हाँ, ज़्यादातर शहरों में रविवार को भी डिलीवरी होती है।" />
              </label>
            </div>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
            <label className={label}>Button text (optional)<input className={`${input} mt-1`} value={draft.linkLabel} onChange={(e) => setDraft({ ...draft, linkLabel: e.target.value })} placeholder="Shipping policy" /></label>
            <label className={label}>Button link (optional)<input className={`${input} mt-1`} value={draft.linkHref} onChange={(e) => setDraft({ ...draft, linkHref: e.target.value })} placeholder="/policies/shipping-policy" /></label>
            <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" className="accent-[#0A0A0A]" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} /> On</label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={busy || !draft.questions.trim() || !draft.answer.trim()} onClick={() => void save()}>{draft.id ? "Save changes" : "Add answer"}</button>
            {draft.id && <button type="button" className={btn} onClick={() => setDraft(empty)}>Cancel</button>}
          </div>
          {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-ok" : "text-alert"}`}>{msg.text}</p>}
        </section>

        <section className="border border-[#0A0A0A]/20 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl">Saved answers <span className="text-sm text-[#5C5C5C]">({answers.length})</span></h2>
            <input className={`${input} max-w-xs`} placeholder="Search answers" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
          <ul className="mt-4 divide-y divide-black/5">
            {shown.map((a) => (
              <li key={a.id} className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-1.5">
                    {a.questions.slice(0, 6).map((q) => <span key={q} className="rounded-full bg-[#F2F2F2] px-2.5 py-1 text-[12px]">{q}</span>)}
                    {a.questions.length > 6 && <span className="px-1 py-1 text-[12px] text-[#8A8A8A]">+{a.questions.length - 6} more</span>}
                  </div>
                  <p className="mt-2 text-sm leading-6 text-[#333]">{a.answer}</p>
                  {a.answerHi && <p className="text-sm leading-6 text-[#5C5C5C]">{a.answerHi}</p>}
                  <p className="mt-1 text-[11px] text-[#8A8A8A]">{a.link ? `Button: ${a.link.label} → ${a.link.href} · ` : ""}Used {a.hits} time{a.hits === 1 ? "" : "s"} · updated {when(a.updatedAt)}</p>
                </div>
                <div className="flex items-start gap-2">
                  <button type="button" className={a.enabled ? "border border-ok/40 px-2.5 py-1.5 text-[11px] uppercase tracking-[0.12em] text-ok" : "border border-black/20 px-2.5 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#8A8A8A]"} disabled={busy} onClick={() => void call({ action: "toggle", id: a.id, enabled: !a.enabled })}>{a.enabled ? "On" : "Off"}</button>
                  <button type="button" className={btn} onClick={() => { setDraft({ id: a.id, questions: a.questions.join("\n"), answer: a.answer, answerHi: a.answerHi ?? "", linkLabel: a.link?.label ?? "", linkHref: a.link?.href ?? "", enabled: a.enabled }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>
                  <button type="button" className={`${btn} border-alert/50 text-alert`} disabled={busy} onClick={() => { if (window.confirm("Delete this answer?")) void call({ action: "delete", id: a.id }); }}>Delete</button>
                </div>
              </li>
            ))}
            {shown.length === 0 && <li className="py-6 text-sm text-[#8A8A8A]">{answers.length ? "No answers match." : "No saved answers yet. Add the questions your customers ask most."}</li>}
          </ul>
        </section>
      </div>

      <aside className="space-y-6">
        <section className="border border-[#0A0A0A]/20 bg-white p-5">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em]">Try a question</h2>
          <p className="mt-1 text-xs text-[#5C5C5C]">See which saved answer the chat would give.</p>
          <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const d = await call({ action: "test", q: testQ }); if (d) setTest({ q: testQ, match: d.match ?? null }); }}>
            <input className={input} value={testQ} onChange={(e) => setTestQ(e.target.value)} placeholder="sunday ko delivery hogi?" />
            <button type="submit" className={primary} disabled={busy || !testQ.trim()}>Try</button>
          </form>
          {test && (
            <div className={`mt-3 border p-3 text-sm ${test.match ? "border-ok/30 bg-ok-soft" : "border-warn/30 bg-warn-soft"}`}>
              {test.match ? (<><p className="font-semibold text-ok">Matched ({test.match.score}%)</p><p className="mt-1 text-[#333]">{test.match.answer}</p></>) : (<><p className="font-semibold text-warn">No saved answer fits.</p><p className="mt-1 text-xs text-[#5C5C5C]">The chat will use its built-in answers or search products.</p><button type="button" className="mt-2 text-xs underline underline-offset-2" onClick={() => setDraft({ ...empty, questions: test.q })}>Create an answer for this</button></>)}
            </div>
          )}
        </section>

        <section className="border border-[#0A0A0A]/20 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em]">Chat couldn&apos;t answer <span className="text-[#8A8A8A]">({unanswered.length})</span></h2>
            {unanswered.length > 0 && <button type="button" className="text-[11px] underline underline-offset-2" disabled={busy} onClick={() => { if (window.confirm("Clear the whole list?")) void call({ action: "clearUnanswered" }); }}>Clear</button>}
          </div>
          <p className="mt-1 text-xs text-[#5C5C5C]">Real questions customers typed. Turn the common ones into answers. Messages with emails, phone or order numbers are never kept.</p>
          <ul className="mt-3 divide-y divide-black/5 text-sm">
            {unanswered.map((u) => (
              <li key={u.text} className="flex items-start justify-between gap-2 py-2">
                <span className="min-w-0"><span className="block break-words">{u.text}</span><span className="text-[11px] text-[#8A8A8A]">{u.count > 1 ? `${u.count} times · ` : ""}{when(u.lastAt)}</span></span>
                <span className="flex shrink-0 gap-2 text-[11px]">
                  <button type="button" className="underline underline-offset-2" onClick={() => { setDraft({ ...empty, questions: u.text }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Answer</button>
                  <button type="button" className="text-[#8A8A8A] underline underline-offset-2" disabled={busy} onClick={() => void call({ action: "dismiss", text: u.text })}>Remove</button>
                </span>
              </li>
            ))}
            {unanswered.length === 0 && <li className="py-2 text-xs text-[#8A8A8A]">Nothing yet.</li>}
          </ul>
        </section>
      </aside>
    </div>
  );
}
