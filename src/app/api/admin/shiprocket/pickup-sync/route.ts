import { NextRequest, NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { linkShiprocketPickupLocations } from "@/lib/fulfilment/pickup-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Owner-only. Reads pickup locations from Shiprocket and links JEEVA pickup addresses. No booking happens here.
export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  try {
    const result = await linkShiprocketPickupLocations(owner.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not reach Shiprocket." }, { status: 502 });
  }
}
