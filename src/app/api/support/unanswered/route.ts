import { NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { normalize, readUnanswered, writeUnanswered } from "@/lib/chat-answers";

export const dynamic = "force-dynamic";
const schema = z.object({ q: z.string().trim().min(3).max(200) });
// Anything that looks like contact details or an order number is not kept.
const PRIVATE = /@|\d{6,}|jv-\d|otp|password|card/i;

/** Notes a question the chat could not answer, so the owner can add a reply for it. */
export async function POST(request: Request) {
  const limited = rateLimit(`chat-unanswered:${clientKey(request)}`, 10, 60_000);
  if (!limited.ok) return NextResponse.json({ ok: false }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || PRIVATE.test(parsed.data.q)) return NextResponse.json({ ok: true });
  const text = parsed.data.q;
  const list = await readUnanswered();
  const key = normalize(text);
  const found = list.find((u) => normalize(u.text) === key);
  const now = new Date().toISOString();
  const next = found
    ? list.map((u) => (u === found ? { ...u, count: u.count + 1, lastAt: now } : u))
    : [{ text, count: 1, lastAt: now }, ...list];
  next.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  await writeUnanswered(next.slice(0, 100));
  return NextResponse.json({ ok: true });
}
