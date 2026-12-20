import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdminPermission } from "@/lib/admin-guard";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getGateway, razorpayReadiness } from "@/lib/payments/gateway-service";
import { performGatewaySwitch, type GatewaySwitchClient } from "@/lib/payments/gateway-policy";
import { loadGatewayOverview } from "@/lib/payments/gateway-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Owner and staff with payments:read may view. No secret values are returned. */
export async function GET(request: NextRequest) {
  const guard = await requireAdminPermission("payments:read");
  if (guard.error) return guard.error;
  const overview = await loadGatewayOverview();

  // Optional live connection probe (?probe=1) — creates no payment.
  if (request.nextUrl.searchParams.get("probe") === "1") {
    const limit = rateLimit(`gateway:probe:${guard.actor.id}`, 6, 60_000);
    if (!limit.ok) return fail("Please wait before testing the connection again.", 429);
    const connection: Record<string, { connected: boolean | null; detail: string }> = {};
    for (const card of overview.cards) {
      if (!card.configured) { connection[card.id] = { connected: null, detail: "Credentials missing" }; continue; }
      try {
          const response = await fetch("https://api.razorpay.com/v1/payments?count=1", {
            headers: { Authorization: "Basic " + Buffer.from(process.env.RAZORPAY_KEY_ID!.trim() + ":" + process.env.RAZORPAY_KEY_SECRET!.trim()).toString("base64") },
            cache: "no-store", signal: AbortSignal.timeout(12000),
          });
          if (!response.ok) throw new Error(`Razorpay rejected the connection (HTTP ${response.status})`);
          connection[card.id] = { connected: true, detail: "API credentials accepted; no payment was created." };
      } catch (error) {
        connection[card.id] = { connected: false, detail: (error instanceof Error ? error.message : "Connection failed").slice(0, 180) };
      }
    }
    return NextResponse.json({ ok: true, ...overview, connection });
  }
  return NextResponse.json({ ok: true, ...overview });
}

/**
 * Switch the active online gateway. SUPER_ADMIN (2FA-verified) only.
 * Exactly one gateway (or none) can be active: it is a single column.
 * A gateway that is not ready cannot be activated (fail closed).
 */
export async function PUT(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) {
    const staff = await requireAdminPermission("payments:read");
    return staff.error ?? fail("Only the Super Admin can change the active payment gateway.", 403);
  }
  if (!isSameOriginRequest(request)) return fail("Request origin could not be verified.", 403);
  const limit = rateLimit(`gateway:switch:${owner.id}:${clientKey(request)}`, 10, 60_000);
  if (!limit.ok) return fail("Too many changes. Please wait a moment.", 429);

  const result = await performGatewaySwitch({
    actor: { id: owner.id, role: "SUPER_ADMIN", isOwner: true },
    body: await request.json().catch(() => null),
    ip: clientKey(request),
    readiness: (id) => getGateway(id).readiness(),
    legacyDefault: razorpayReadiness().launchFlag ? "RAZORPAY" : null,
    client: db as unknown as GatewaySwitchClient,
  });
  if (!result.ok) return fail(result.error, result.status);
  return NextResponse.json({ ok: true, ...(await loadGatewayOverview()) });
}
