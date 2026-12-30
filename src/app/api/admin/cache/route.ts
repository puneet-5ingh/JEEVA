import { NextRequest, NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { cacheStats, clearCache } from "@/lib/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Owner only: storefront cache numbers (hits, misses, coalesced loads, entries). */
export async function GET() {
  if (!(await getOwnerSession())) return NextResponse.json({ error: "Owner sign-in required." }, { status: 401 });
  return NextResponse.json(cacheStats(), { headers: { "Cache-Control": "no-store" } });
}

/** Owner only: empty the storefront cache (the next visitors reload from the database). */
export async function POST(request: NextRequest) {
  if (!(await getOwnerSession())) return NextResponse.json({ error: "Owner sign-in required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  clearCache();
  return NextResponse.json({ ok: true, ...cacheStats() });
}
