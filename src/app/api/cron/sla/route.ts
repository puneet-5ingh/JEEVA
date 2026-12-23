import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { secretsMatch } from "@/lib/request-origin";
import { recordCronRun } from "@/lib/cron-heartbeat";
import { detectSlaBreaches } from "@/lib/sla/detect";
import { slaDedupeKey } from "@/lib/sla/policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Scheduled SLA check. Call every 15 minutes:
 *   POST /api/cron/sla  with  Authorization: Bearer <CRON_SECRET>
 * Queues one owner alert per breach (in-app always; email/WhatsApp when configured).
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || request.headers.get("x-cron-secret");
  if (!secret || !secretsMatch(provided, secret)) {
    return NextResponse.json({ error: "Cron authentication required." }, { status: 401 });
  }
  await recordCronRun("sla");

  const now = new Date();
  const { breaches, checkedOrders, checkedReturns, checkedSellerOrders } = await detectSlaBreaches(now);

  let inAppCreated = 0;
  if (breaches.length > 0) {
    await db.$transaction(async (tx) => {
      for (const breach of breaches) {
        const dedupeKey = slaDedupeKey(breach.rule, breach.entityId, breach.enteredAt);
        const reference =
          breach.subject === "ORDER" ? `Order ${breach.orderNumber}`
          : breach.subject === "SELLER" ? `Seller ${breach.sellerName ?? ""} on order ${breach.orderNumber}`
          : `Return for order ${breach.orderNumber}`;
        const title = `SLA breach: ${breach.rule.label}`;
        const body = `${reference}: ${breach.rule.label.toLowerCase()} for ${breach.hoursOver} hours beyond the ${breach.rule.limitHours}-hour limit.`;
        const data = { ruleId: breach.rule.id, entityId: breach.entityId, orderId: breach.orderId, limitHours: breach.rule.limitHours, hoursOver: breach.hoursOver };
        // In-app row is always created, so the owner sees the breach in the SLA monitor.
        const inApp = await tx.notification.createMany({
          data: [{ audience: "OWNER", channel: "IN_APP", type: "SLA_BREACH", title, body, status: "SENT", sentAt: now, dedupeKey: dedupeKey + "-inapp", data }],
          skipDuplicates: true,
        });
        inAppCreated += inApp.count;
        // The seller gets their own reminder in the seller portal. No internal limits or other sellers' data.
        if (breach.subject === "SELLER" && breach.sellerId) {
          const sellerBody = breach.rule.id === "SELLER_ACCEPT"
            ? `Order ${breach.orderNumber} is waiting for you to accept it. Please accept or request cancellation now.`
            : `Order ${breach.orderNumber} is waiting to be packed and marked ready to ship.`;
          await tx.notification.createMany({
            data: [{ audience: "SELLER", channel: "IN_APP", type: "SELLER_SLA_REMINDER", title: "Order needs your action", body: sellerBody, status: "SENT", sentAt: now, dedupeKey: dedupeKey + "-seller", data: { sellerId: breach.sellerId, orderId: breach.orderId, subOrderId: breach.entityId } }],
            skipDuplicates: true,
          });
        }
        const external = [
          ...(process.env.OWNER_EMAIL ? [{ audience: "OWNER", channel: "EMAIL" as const, type: "SLA_BREACH", title, body, recipient: process.env.OWNER_EMAIL, status: "PENDING" as const, dedupeKey: dedupeKey + "-email", data }] : []),
          ...(process.env.OWNER_WHATSAPP ? [{ audience: "OWNER", channel: "WHATSAPP" as const, type: "SLA_BREACH", title, body, recipient: process.env.OWNER_WHATSAPP, status: "PENDING" as const, dedupeKey: dedupeKey + "-whatsapp", data }] : []),
        ];
        if (external.length) await tx.notification.createMany({ data: external, skipDuplicates: true });
      }
    });
  }

  return NextResponse.json({
    ok: true,
    checkedOrders,
    checkedReturns,
    checkedSellerOrders,
    breaches: breaches.length,
    newInAppAlerts: inAppCreated,
    externalChannelsConfigured: { email: Boolean(process.env.OWNER_EMAIL), whatsapp: Boolean(process.env.OWNER_WHATSAPP) },
  });
}
