import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { MAX_DAILY_CAP, loadShipSettings, recentShipActivity, saveShipSettings, waitingParcelCount } from "@/lib/shipping-automation";
import { isShiprocketConfigured } from "@/lib/shiprocket";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    book: z.boolean().optional(),
    label: z.boolean().optional(),
    dailyCap: z.number().int().min(1).max(MAX_DAILY_CAP).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Send at least one setting.");

async function snapshot() {
  const [settings, waiting, recent] = await Promise.all([loadShipSettings(), waitingParcelCount(), recentShipActivity()]);
  return { settings, waiting, recent, shiprocketConfigured: isShiprocketConfigured() };
}

export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner sign-in required." }, { status: 401 });
  return NextResponse.json(await snapshot(), { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner sign-in required." }, { status: 401 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid settings." }, { status: 400 });
  await saveShipSettings(parsed.data, owner.id);
  return NextResponse.json(await snapshot());
}
