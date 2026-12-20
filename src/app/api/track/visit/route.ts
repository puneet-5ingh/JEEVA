import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";

export const runtime = "nodejs";

// A visit ends after 30 minutes without a heartbeat; a later return starts a new session.
const IDLE_MS = 30 * 60 * 1000;

const bodySchema = z.object({
  visitorId: z.string().min(8).max(80),
  sessionId: z.string().min(8).max(40).optional(),
  path: z.string().min(1).max(200),
  referrer: z.string().max(300).optional(),
  utmSource: z.string().max(60).optional(),
});

// Groups where a visitor came from. Own-site referrers count as direct.
function classifySource(utm: string | undefined, referrer: string | undefined, ownHost: string) {
  const campaign = utm?.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40);
  if (campaign) return campaign;
  if (!referrer) return "direct";
  let host: string;
  try {
    host = new URL(referrer).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "direct";
  }
  if (!host || host === ownHost.replace(/^www\./, "").toLowerCase()) return "direct";
  if (host.includes("google.")) return "google";
  if (host.includes("instagram.")) return "instagram";
  if (host.includes("facebook.") || host === "fb.com") return "facebook";
  if (host.includes("youtube.") || host === "youtu.be") return "youtube";
  if (host.includes("bing.")) return "bing";
  if (host.includes("whatsapp.") || host === "wa.me") return "whatsapp";
  return host.slice(0, 60);
}

export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  const { visitorId, sessionId, path, referrer, utmSource } = parsed.data;

  // Admin and API calls are not visitors.
  if (path.startsWith("/admin") || path.startsWith("/api") || path.startsWith("/design-system")) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const now = new Date();
  const existing = sessionId
    ? await db.visitorSession.findFirst({ where: { id: sessionId, visitorId }, select: { id: true, lastSeenAt: true, exitPath: true } })
    : null;

  if (existing && now.getTime() - existing.lastSeenAt.getTime() < IDLE_MS) {
    const pathChanged = existing.exitPath !== path;
    await db.visitorSession.update({
      where: { id: existing.id },
      data: {
        lastSeenAt: now,
        exitPath: path,
        ...(pathChanged ? { pageViews: { increment: 1 } } : {}),
      },
    });
    return NextResponse.json({ ok: true, sessionId: existing.id });
  }

  const created = await db.visitorSession.create({
    data: { visitorId, landingPath: path, exitPath: path, startedAt: now, lastSeenAt: now, pageViews: 1, source: classifySource(utmSource, referrer, request.nextUrl.hostname) },
    select: { id: true },
  });
  return NextResponse.json({ ok: true, sessionId: created.id });
}
