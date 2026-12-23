import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { secretsMatch } from "@/lib/request-origin";
import { recordCronRun } from "@/lib/cron-heartbeat";
import { releaseReservations } from "@/lib/inventory/stock-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Releases online-checkout holds whose 15-minute payment window has passed without payment.
 * Call every 5 minutes:
 *   POST /api/cron/inventory-reservations  with  Authorization: Bearer <CRON_SECRET>
 * Paid orders keep their stock. A later capture re-holds stock if the hold has gone.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || request.headers.get("x-cron-secret");
  if (!secret || !secretsMatch(provided, secret)) {
    return NextResponse.json({ error: "Cron authentication required." }, { status: 401 });
  }
  await recordCronRun("inventory-reservations");

  const expired = await db.stockReservation.findMany({
    where: { status: "ACTIVE", expiresAt: { lt: new Date() } },
    select: { orderId: true },
    distinct: ["orderId"],
    take: 200,
  });

  let released = 0;
  let skipped = 0;
  for (const row of expired) {
    if (!row.orderId) continue;
    const orderId = row.orderId;
    const count = await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: { status: true, payments: { select: { status: true } } },
      });
      const paid = order?.payments.some((payment) => ["PROCESSING", "CAPTURED", "COD_COLLECTED", "PARTIALLY_REFUNDED"].includes(payment.status)) ?? true;
      if (!order || paid || order.status !== "PENDING_CONFIRMATION") return 0;
      const result = await releaseReservations(tx, { orderId });
      return result.released;
    });
    if (count > 0) released += count;
    else skipped += 1;
  }

  return NextResponse.json({ ok: true, ordersChecked: expired.length, holdsReleased: released, ordersSkipped: skipped });
}
