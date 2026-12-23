import { NextRequest, NextResponse } from "next/server";
import { secretsMatch } from "@/lib/request-origin";
import { recordCronRun } from "@/lib/cron-heartbeat";
import { runSupplierAccruals } from "@/lib/finance/supplier-ledger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Daily supplier accrual run. Records payables for delivered items whose
 * return window has passed with no open return. Idempotent.
 * Schedule:  POST /api/cron/supplier-ledger  with  Authorization: Bearer <CRON_SECRET>
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || request.headers.get("x-cron-secret");
  if (!secret || !secretsMatch(provided, secret)) {
    return NextResponse.json({ error: "Cron authentication required." }, { status: 401 });
  }
  await recordCronRun("supplier-ledger");
  const result = await runSupplierAccruals();
  return NextResponse.json({ ok: true, accrued: result.accrued, skipped: result.skipped.slice(0, 50) });
}
