"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Question = { id: string; product: string; question: string; answer: string | null; status: string; askedOn: string };

const button = "border border-[#0A0A0A]/40 px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10 disabled:opacity-40";

export default function SellerQuestionsClient({ questions }: { questions: Question[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function send(id: string, body: unknown) {
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/seller/questions/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMessage(data.error ?? "Something went wrong."); return; }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {message ? <p role="status" className="text-xs text-[#0A0A0A]">{message}</p> : null}
      {questions.length ? questions.map((q) => (
        <article key={q.id} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A8A8A]">
            <span>{q.product}</span><span>{q.askedOn} · {q.status.toLowerCase()}</span>
          </div>
          <p className="mt-3 text-sm text-[#0A0A0A]">Q: {q.question}</p>
          {q.answer ? <p className="mt-2 text-sm text-[#5C5C5C]">A: {q.answer}</p> : (
            <form className="mt-4 flex flex-wrap gap-3" onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              send(q.id, { action: "answer", answer: String(f.get("answer") ?? "") });
            }}>
              <label className="flex-1 text-xs text-[#5C5C5C]">Your answer
                <textarea name="answer" required minLength={2} maxLength={1000} rows={2} className="mt-1 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A]" />
              </label>
              <button type="submit" disabled={busy} className={button}>Post answer</button>
            </form>
          )}
          {q.status !== "HIDDEN" ? <button className="mt-3 text-xs text-[#8A8A8A] hover:text-[#0A0A0A]" disabled={busy} onClick={() => send(q.id, { action: "hide" })}>Hide question</button> : null}
        </article>
      )) : <p className="py-8 text-center text-sm text-[#8A8A8A]">No customer questions yet.</p>}
    </div>
  );
}
