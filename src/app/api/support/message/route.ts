import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isSameOriginRequest } from "@/lib/request-origin";
import { clientKey, rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  message: z.string().trim().min(5).max(2000),
});

/** Chat "write to us" form: opens a support ticket the team answers from Admin › Support. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const limit = rateLimit(`chat-message:${clientKey(request)}`, 3, 15 * 60_000);
  if (!limit.ok) return NextResponse.json({ error: "Please wait a few minutes before sending another message." }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and a message of at least 5 characters." }, { status: 400 });
  await db.supportTicket.create({
    data: {
      email: parsed.data.email,
      subject: `Chat: ${parsed.data.message.slice(0, 60)}`,
      messages: { create: { body: parsed.data.message } },
    },
  });
  return NextResponse.json({ ok: true });
}
