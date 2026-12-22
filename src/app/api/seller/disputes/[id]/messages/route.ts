import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { isSameOriginRequest } from "@/lib/request-origin";
import { rateLimit } from "@/lib/rate-limit";
import { isOpenDispute } from "@/lib/disputes";

export const runtime = "nodejs";

const schema = z.object({ body: z.string().trim().min(2).max(2000) });

/** Seller replies on a dispute about their own item. The first reply moves it to "Seller responded". */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  if (!rateLimit(`seller-dispute-msg:${auth.seller.id}`, 60, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many messages. Try again later." }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write a reply." }, { status: 400 });
  const { id } = await context.params;
  const dispute = await db.dispute.findFirst({ where: { id, sellerId: auth.seller.id }, select: { id: true, status: true, order: { select: { orderNumber: true } } } });
  if (!dispute) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!isOpenDispute(dispute.status)) return NextResponse.json({ error: "This dispute is closed." }, { status: 409 });
  const now = new Date();
  await db.$transaction([
    db.disputeMessage.create({ data: { disputeId: dispute.id, authorRole: "SELLER", authorId: auth.customer.id, body: parsed.data.body } }),
    ...(dispute.status === "OPEN" ? [db.dispute.update({ where: { id: dispute.id }, data: { status: "SELLER_RESPONDED" } })] : []),
    db.notification.create({ data: { audience: "OWNER", channel: "IN_APP", type: "DISPUTE_SELLER_REPLY", title: "Seller replied on a dispute", body: `Order ${dispute.order.orderNumber}: ${parsed.data.body.slice(0, 160)}`, status: "SENT", sentAt: now, data: { disputeId: dispute.id } } }),
  ]);
  return NextResponse.json({ ok: true }, { status: 201 });
}
