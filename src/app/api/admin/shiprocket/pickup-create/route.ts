import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { createShiprocketPickupLocations } from "@/lib/fulfilment/pickup-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ addressId: z.string().trim().min(1).max(64).optional() });

// Owner-only. Creates missing pickup locations in Shiprocket (one address, or all unlinked when addressId is omitted).
export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  try {
    const result = await createShiprocketPickupLocations(owner.id, parsed.data.addressId);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not reach Shiprocket." }, { status: 502 });
  }
}
