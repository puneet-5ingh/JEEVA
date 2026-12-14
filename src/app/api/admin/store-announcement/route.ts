import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { parseAnnouncementSettings, validateAnnouncementInput } from "@/lib/store-announcement";

export const dynamic = "force-dynamic";
const SETTING_KEY = "store.announcement";

export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const setting = await db.siteSetting.findUnique({ where: { key: SETTING_KEY } });
  return NextResponse.json(parseAnnouncementSettings(setting?.value), { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const value = validateAnnouncementInput(body);
  if (!value) return NextResponse.json({ error: "Invalid settings. Use up to five messages (140 characters each), and add a message when enabled." }, { status: 400 });
  await db.siteSetting.upsert({
    where: { key: SETTING_KEY },
    create: { key: SETTING_KEY, value },
    update: { value },
  });
  return NextResponse.json({ success: true, ...value }, { headers: { "Cache-Control": "no-store" } });
}
