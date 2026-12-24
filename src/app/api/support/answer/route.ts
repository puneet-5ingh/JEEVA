import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { bestAnswer, cachedAnswers, phraseScore, readAnswers, writeAnswers } from "@/lib/chat-answers";

export const dynamic = "force-dynamic";
const schema = z.object({ q: z.string().trim().min(1).max(200), lang: z.enum(["en", "hi"]).default("en") });

/** The owner's saved answers first, then the Help & FAQ entries from the admin. Null when nothing fits. */
export async function POST(request: Request) {
  const limited = rateLimit(`chat-answer:${clientKey(request)}`, 60, 60_000);
  if (!limited.ok) return NextResponse.json({ answer: null }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ answer: null }, { status: 400 });
  const { q, lang } = parsed.data;

  const match = bestAnswer(q, await cachedAnswers());
  if (match) {
    // Count how often each saved answer helps (best effort, never blocks the reply).
    void readAnswers().then((list) => writeAnswers(list.map((a) => (a.id === match.answer.id ? { ...a, hits: a.hits + 1 } : a)))).catch(() => undefined);
    const a = match.answer;
    return NextResponse.json({ answer: { text: lang === "hi" && a.answerHi ? a.answerHi : a.answer, link: a.link } });
  }

  const faqs = await db.faq.findMany({ where: { isActive: true }, select: { question: true, answer: true }, take: 200 });
  let best: { text: string; score: number } | null = null;
  for (const f of faqs) {
    const score = phraseScore(q, f.question);
    if (!best || score > best.score) best = { text: f.answer, score };
  }
  if (best && best.score >= 0.8) return NextResponse.json({ answer: { text: best.text.slice(0, 1500), link: { label: lang === "hi" ? "मदद और संपर्क" : "Help & contact", href: "/contact" } } });
  return NextResponse.json({ answer: null });
}
