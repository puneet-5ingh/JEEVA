import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { SELLER_PORTAL_SETTING_KEY, getSellerPortalSettings } from "@/lib/seller-portal-settings";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  portalEnabled: z.boolean(),
  submissionsEnabled: z.boolean(),
});

// Owner only. Staff cannot change seller access.
export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getSellerPortalSettings(), { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid settings." }, { status: 400 });
  const value = parsed.data;
  await db.siteSetting.upsert({
    where: { key: SELLER_PORTAL_SETTING_KEY },
    create: { key: SELLER_PORTAL_SETTING_KEY, value },
    update: { value },
  });
  return NextResponse.json({ success: true, ...value }, { headers: { "Cache-Control": "no-store" } });
}
