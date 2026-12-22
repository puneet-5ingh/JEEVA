import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { rateLimit } from "@/lib/rate-limit";
import { isOpenDispute } from "@/lib/disputes";

export const runtime = "nodejs";

const schema = z.object({ body: z.string().trim().min(2).max(2000) });

/** Buyer adds a message to their own open dispute. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!rateLimit(`dispute-msg:${customer.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many messages. Try again later." }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write a message." }, { status: 400 });
  const { id } = await context.params;
  const dispute = await db.dispute.findFirst({ where: { id, userId: customer.id }, select: { id: true, status: true, sellerId: true, order: { select: { orderNumber: true } } } });
  if (!dispute) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!isOpenDispute(dispute.status)) return NextResponse.json({ error: "This dispute is closed." }, { status: 409 });
  await db.$transaction([
    db.disputeMessage.create({ data: { disputeId: dispute.id, authorRole: "BUYER", authorId: customer.id, body: parsed.data.body } }),
    ...(dispute.sellerId
      ? [db.notification.create({ data: { audience: "SELLER", channel: "IN_APP", type: "DISPUTE_MESSAGE", title: "New message on a dispute", body: `Order ${dispute.order.orderNumber}: the buyer added a message.`, status: "SENT", sentAt: new Date(), data: { sellerId: dispute.sellerId, disputeId: dispute.id } } })]
      : []),
  ]);
  return NextResponse.json({ ok: true }, { status: 201 });
}
