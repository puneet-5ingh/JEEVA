"use client";

import { useEffect, useState } from "react";
import { cachedJson } from "@/lib/client-cache";
import { useRouter } from "next/navigation";

type Item = { id: string; question: string; answer: string | null; askerName: string | null; answeredAt: string | null };

export function ProductQuestions({ productId }: { productId: string }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    cachedJson<{ questions?: typeof items }>(`/api/products/${productId}/questions`).then((d) => { if (active) setItems(d.questions || []); }).catch(() => undefined);
    return () => { active = false; };
  }, [productId]);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/api/products/${productId}/questions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: text }) });
      const data = await res.json();
      if (res.status === 401) { router.push("/account/login"); return; }
      if (!res.ok) throw new Error(data.error || "Unable to send your question.");
      setMessage(data.message || "Your question was sent to the seller.");
      setText("");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Unable to send your question.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-16 border-t border-neutral-200 pt-10">
      <p className="text-[10px] uppercase tracking-[.24em] text-[#7E7E7E]">Questions</p>
      <h2 className="mt-2 font-serif text-3xl">Ask about this product</h2>
      <div className="mt-7 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          {items.length ? items.map((q) => (
            <article key={q.id} className="border-b border-neutral-200 pb-5">
              <p className="text-sm font-semibold">Q: {q.question}</p>
              <p className="mt-2 text-sm leading-6 text-neutral-600">A: {q.answer}</p>
              <p className="mt-2 text-[11px] text-neutral-400">{q.askerName ?? "Customer"}</p>
            </article>
          )) : <p className="text-sm text-neutral-500">No questions answered yet.</p>}
        </div>
        <form onSubmit={ask} className="h-fit border border-neutral-200 bg-white p-5">
          <h3 className="font-serif text-xl">Ask the seller</h3>
          <p className="mt-2 text-xs leading-5 text-neutral-500">Answers are posted here once the seller replies. Sign in to ask.</p>
          <label className="mt-4 block text-xs">Your question
            <textarea required minLength={5} maxLength={500} rows={4} value={text} onChange={(e) => setText(e.target.value)} className="mt-2 w-full border border-neutral-200 p-3" />
          </label>
          {message ? <p role="status" className="mt-3 text-xs text-[#636363]">{message}</p> : null}
          <button disabled={busy} className="mt-4 w-full rounded-full bg-onyx px-5 py-3 text-[10px] uppercase tracking-widest text-white disabled:opacity-50">{busy ? "Sending…" : "Send question"}</button>
        </form>
      </div>
    </section>
  );
}
