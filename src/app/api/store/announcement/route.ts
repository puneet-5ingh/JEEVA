import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { DEFAULT_ANNOUNCEMENT_SETTINGS, parseAnnouncementSettings } from "@/lib/store-announcement";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const setting = await db.siteSetting.findUnique({ where: { key: "store.announcement" } });
    const value = parseAnnouncementSettings(setting?.value);
    return NextResponse.json(value, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return NextResponse.json(DEFAULT_ANNOUNCEMENT_SETTINGS, { headers: { "Cache-Control": "no-store, max-age=0" } });
  }
}
