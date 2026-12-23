import { NextRequest, NextResponse } from "next/server";
import { secretsMatch } from "@/lib/request-origin";
import { recordCronRun } from "@/lib/cron-heartbeat";
import { isShiprocketConfigured } from "@/lib/shiprocket";
import { findShipmentsDueForSync, syncShipmentTracking } from "@/lib/fulfilment/tracking-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Scheduled tracking reconciliation (safety net for missed webhooks).
 * Call every 1–2 hours:  POST /api/cron/shipments  with  Authorization: Bearer <CRON_SECRET>
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || request.headers.get("x-cron-secret");
  if (!secret || !secretsMatch(provided, secret)) {
    return NextResponse.json({ error: "Cron authentication required." }, { status: 401 });
  }
  await recordCronRun("shipments");
  if (!isShiprocketConfigured()) {
    return NextResponse.json({ ok: false, skipped: "Shiprocket not configured." }, { status: 200 });
  }

  const due = await findShipmentsDueForSync(25);
  let synced = 0;
  let events = 0;
  const failures: { shipmentId: string; message: string }[] = [];
  for (const { id } of due) {
    try {
      const result = await syncShipmentTracking(id);
      if (result.ok) {
        synced += 1;
        events += result.applied;
      } else {
        failures.push({ shipmentId: id, message: result.message });
      }
    } catch (error) {
      failures.push({ shipmentId: id, message: error instanceof Error ? error.message : "Sync failed" });
    }
  }
  return NextResponse.json({ ok: true, checked: due.length, synced, events, failures });
}
