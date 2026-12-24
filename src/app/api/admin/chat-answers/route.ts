import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { bestAnswer, normalize, readAnswers, readUnanswered, writeAnswers, writeUnanswered } from "@/lib/chat-answers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const link = z.object({ label: z.string().trim().max(60), href: z.string().trim().max(300).refine((h) => h.startsWith("/") || h.startsWith("https://"), "Links must start with / or https://") }).nullable();
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    id: z.string().max(60).optional(),
    questions: z.array(z.string().trim().min(2).max(200)).min(1, "Add at least one way a customer might ask.").max(30),
    answer: z.string().trim().min(2, "Write the reply.").max(1500),
    answerHi: z.string().trim().max(1500).optional(),
    link,
    enabled: z.boolean().default(true),
  }),
  z.object({ action: z.literal("delete"), id: z.string().max(60) }),
  z.object({ action: z.literal("toggle"), id: z.string().max(60), enabled: z.boolean() }),
  z.object({ action: z.literal("test"), q: z.string().trim().min(1).max(200) }),
  z.object({ action: z.literal("dismiss"), text: z.string().max(200) }),
  z.object({ action: z.literal("clearUnanswered") }),
]);

/** Owner-only: chat answers and the list of questions the chat could not answer. */
export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const input = parsed.data;
  const list = await readAnswers();

  if (input.action === "test") {
    const match = bestAnswer(input.q, list);
    return NextResponse.json({ ok: true, match: match ? { id: match.answer.id, answer: match.answer.answer, score: Math.round(match.score * 100) } : null });
  }
  if (input.action === "dismiss" || input.action === "clearUnanswered") {
    const pending = await readUnanswered();
    await writeUnanswered(input.action === "dismiss" ? pending.filter((u) => normalize(u.text) !== normalize(input.text)) : []);
    return NextResponse.json({ ok: true, message: input.action === "dismiss" ? "Removed." : "List cleared." });
  }

  let next = list;
  let message = "Saved.";
  if (input.action === "save") {
    const questions = [...new Set(input.questions.map((q) => q.trim()).filter(Boolean))];
    const entry = {
      id: input.id ?? randomUUID(),
      questions,
      answer: input.answer,
      answerHi: input.answerHi || null,
      link: input.link && input.link.href ? { label: input.link.label || "Open", href: input.link.href } : null,
      enabled: input.enabled,
      hits: list.find((a) => a.id === input.id)?.hits ?? 0,
      updatedAt: new Date().toISOString(),
    };
    next = input.id && list.some((a) => a.id === input.id) ? list.map((a) => (a.id === input.id ? entry : a)) : [entry, ...list];
    if (next.length > 300) return NextResponse.json({ error: "Up to 300 answers." }, { status: 400 });
    // Questions now answered leave the "not answered" list.
    const pending = await readUnanswered();
    await writeUnanswered(pending.filter((u) => !bestAnswer(u.text, [entry])));
    message = input.id ? "Answer updated." : "Answer added. The chat uses it right away.";
  } else if (input.action === "delete") {
    next = list.filter((a) => a.id !== input.id);
    message = "Answer deleted.";
  } else {
    next = list.map((a) => (a.id === input.id ? { ...a, enabled: input.enabled } : a));
    message = input.enabled ? "Answer switched on." : "Answer switched off.";
  }
  await writeAnswers(next);
  await db.auditLog.create({ data: { actorId: owner.id, action: "CHAT_ANSWERS_UPDATED", entity: "SiteSetting", entityId: "chat.answers", after: { action: input.action, count: next.length } } });
  return NextResponse.json({ ok: true, message });
}
