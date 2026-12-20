import { NextRequest, NextResponse } from "next/server";
import { createOnlineCheckout } from "@/lib/payments/online-checkout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Starts an online payment with the SUPER_ADMIN-selected gateway.
 * The request body never names a provider; one is resolved server-side.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  return createOnlineCheckout(request, body);
}

export function GET() {
  return NextResponse.json({ error: "Use POST to start an online payment." }, { status: 405 });
}
