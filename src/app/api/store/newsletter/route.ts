import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isSameOriginRequest } from "@/lib/request-origin";
import { clientKey, rateLimit } from "@/lib/rate-limit";

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(200) });

/** Footer email signup. Stores the address with consent time; re-subscribing clears an earlier unsubscribe. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const limit = rateLimit(`newsletter:${clientKey(request)}`, 5, 10 * 60_000);
  if (!limit.ok) return NextResponse.json({ error: "Please try again in a few minutes." }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  await db.newsletterSubscriber.upsert({
    where: { email: parsed.data.email },
    create: { email: parsed.data.email, source: "footer" },
    update: { unsubscribedAt: null, consentedAt: new Date(), source: "footer" },
  });
  return NextResponse.json({ ok: true });
}
