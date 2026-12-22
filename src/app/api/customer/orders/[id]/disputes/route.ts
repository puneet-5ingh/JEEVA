import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { rateLimit } from "@/lib/rate-limit";
import { disputeEligibility, DISPUTE_REASONS, OPEN_DISPUTE_STATUSES, SELLER_RESPONSE_HOURS } from "@/lib/disputes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  reason: z.enum(DISPUTE_REASONS.map((r) => r.value) as [string, ...string[]]),
  orderItemId: z.string().min(1).max(100).optional().nullable(),
  description: z.string().trim().min(20, "Describe the problem in at least 20 characters.").max(2000),
});

type Context = { params: Promise<{ id: string }> };

/** The buyer's disputes for one of their own orders, with the thread (no seller or admin identities). */
export async function GET(_request: NextRequest, context: Context) {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await context.params;
  const order = await db.order.findFirst({ where: { id, userId: customer.id }, select: { id: true } });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const disputes = await db.dispute.findMany({
    where: { orderId: order.id, userId: customer.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, reason: true, status: true, description: true, orderItemId: true, resolution: true, resolvedAmount: true, createdAt: true, resolvedAt: true,
      messages: { orderBy: { createdAt: "asc" }, select: { id: true, authorRole: true, body: true, createdAt: true } },
    },
  });
  return NextResponse.json({ disputes: disputes.map((d) => ({ ...d, resolvedAmount: d.resolvedAmount?.toString() ?? null })) });
}

export async function POST(request: NextRequest, context: Context) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const limit = rateLimit(`dispute-open:${customer.id}`, 5, 24 * 60 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Too many problem reports today. Please contact support." }, { status: 429 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the problem details." }, { status: 400 });
  const { id } = await context.params;

  const order = await db.order.findFirst({
    where: { id, userId: customer.id },
    select: { id: true, orderNumber: true, status: true, placedAt: true, isDemo: true, items: { select: { id: true, sellerId: true, titleSnapshot: true } } },
  });
  if (!order || order.isDemo) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const eligible = disputeEligibility(order);
  if (!eligible.ok) return NextResponse.json({ error: eligible.reason }, { status: 409 });

  const item = parsed.data.orderItemId ? order.items.find((i) => i.id === parsed.data.orderItemId) : null;
  if (parsed.data.orderItemId && !item) return NextResponse.json({ error: "Choose an item from this order." }, { status: 400 });
  // The seller is the item's seller, or the only seller on the order. Store-owned items have none.
  const sellerIds = [...new Set(order.items.map((i) => i.sellerId).filter((s): s is string => Boolean(s)))];
  const sellerId = item ? item.sellerId : sellerIds.length === 1 && order.items.every((i) => i.sellerId) ? sellerIds[0]! : null;

  const existing = await db.dispute.findFirst({
    where: { orderId: order.id, userId: customer.id, status: { in: OPEN_DISPUTE_STATUSES }, orderItemId: item?.id ?? null },
    select: { id: true },
  });
  if (existing) return NextResponse.json({ error: "A problem report for this is already open. Add a message to it instead.", disputeId: existing.id }, { status: 409 });

  const now = new Date();
  const dispute = await db.$transaction(async (tx) => {
    const created = await tx.dispute.create({
      data: {
        orderId: order.id,
        orderItemId: item?.id ?? null,
        userId: customer.id,
        sellerId,
        reason: parsed.data.reason as never,
        description: parsed.data.description,
        respondBy: new Date(now.getTime() + SELLER_RESPONSE_HOURS * 3_600_000),
        messages: { create: { authorRole: "BUYER", authorId: customer.id, body: parsed.data.description } },
      },
      select: { id: true },
    });
    await tx.notification.create({
      data: { audience: "OWNER", channel: "IN_APP", type: "DISPUTE_OPENED", title: "New buyer dispute", body: `Order ${order.orderNumber}: ${parsed.data.description.slice(0, 160)}`, status: "SENT", sentAt: now, data: { disputeId: created.id, orderId: order.id } },
    });
    if (sellerId) {
      await tx.notification.create({
        data: { audience: "SELLER", channel: "IN_APP", type: "DISPUTE_OPENED", title: "A buyer reported a problem", body: `Order ${order.orderNumber}: please reply within ${SELLER_RESPONSE_HOURS} hours in Disputes.`, status: "SENT", sentAt: now, data: { sellerId, disputeId: created.id } },
      });
    }
    await tx.auditLog.create({ data: { actorId: customer.id, action: "DISPUTE_OPENED", entity: "Dispute", entityId: created.id, after: { orderId: order.id, reason: parsed.data.reason, orderItemId: item?.id ?? null } } });
    return created;
  });

  return NextResponse.json({ ok: true, id: dispute.id, message: "Problem reported. The seller has 48 hours to reply, then JEEVA reviews it." }, { status: 201 });
}
