import { NextRequest, NextResponse } from "next/server";
import { secretsMatch } from "@/lib/request-origin";
import { runOrderAutomations } from "@/lib/order-automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Scheduled order automations. Call every 15 minutes:
 *   POST /api/cron/order-automation  with  Authorization: Bearer <CRON_SECRET>
 * Does nothing unless the owner has turned a rule on.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || request.headers.get("x-cron-secret");
  if (!secret || !secretsMatch(provided, secret)) {
    return NextResponse.json({ error: "Cron authentication required." }, { status: 401 });
  }
  const results = await runOrderAutomations("cron", null);
  return NextResponse.json({ ok: true, ranRules: results.length, results });
}
