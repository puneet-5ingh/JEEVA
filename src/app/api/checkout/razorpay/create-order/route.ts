import { NextRequest, NextResponse } from "next/server";
import { createOnlineCheckout } from "@/lib/payments/online-checkout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Backward-compatible alias kept for older checkout builds.
 *
 * It no longer forces Razorpay: the server still resolves the active gateway,
 * so a customer cannot reach a disabled provider by calling this legacy URL.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  return createOnlineCheckout(request, body);
}
