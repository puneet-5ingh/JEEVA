import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z.object({ paymentId: z.string().min(1), confirmedCashReceived: z.literal(true), note: z.string().trim().min(10, "Describe the settlement evidence (e.g. bank UTR / courier remittance id).").max(300) });
function fail(message: string, status: number) { return NextResponse.json({ error: message }, { status }); }

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return fail("Owner authentication required.", 401);
  const origin = request.headers.get("origin"), appUrl = process.env.APP_URL;
  if (!origin || !appUrl) return fail("Request origin could not be verified.", 403);
  try { if (new URL(origin).origin !== new URL(appUrl).origin) return fail("Cross-origin request rejected.", 403); } catch { return fail("Invalid request origin.", 403); }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid COD confirmation.", 400);
  const { id } = await context.params;
  try {
    const result = await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id }, include: { payments: true, shipments: { select: { trackingNumber: true, status: true } } } });
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.isDemo) throw new Error("DEMO_ORDER");
      if (order.status !== "DELIVERED") throw new Error("ORDER_NOT_DELIVERED");
      // Courier-shipped COD must be settled through the remittance ledger (bank UTR + per-parcel amounts).
      if (order.shipments.some((s) => s.status !== "CANCELLED" && s.trackingNumber)) throw new Error("USE_REMITTANCE");
      const payment = order.payments.find((item) => item.id === parsed.data.paymentId && item.provider === "COD");
      if (!payment) throw new Error("COD_PAYMENT_NOT_FOUND");
      if (payment.amount.toFixed(2) !== order.grandTotal.toFixed(2)) throw new Error("COD_AMOUNT_MISMATCH");
      const changed = await tx.payment.updateMany({ where: { id: payment.id, status: "COD_PENDING" }, data: { status: "COD_COLLECTED", capturedAt: new Date() } });
      if (changed.count !== 1) throw new Error("COD_ALREADY_RECONCILED");
      await tx.auditLog.create({ data: { actorId: owner.id, action: "COD_CASH_COLLECTED", entity: "Payment", entityId: payment.id, before: { status: payment.status }, after: { status: "COD_COLLECTED", amount: payment.amount.toString(), note: parsed.data.note || null }, ip: request.headers.get("x-real-ip")?.slice(0,64) ?? null } });
      await tx.notification.create({ data: { audience: "OWNER", channel: "IN_APP", type: "COD_PAYMENT_RECONCILED", title: "COD payment reconciled", body: "Cash collection confirmed for " + order.orderNumber + ".", data: { orderId: order.id, paymentId: payment.id }, dedupeKey: "cod-collected-" + payment.id } });
      return { orderNumber: order.orderNumber, amount: payment.amount.toString(), status: "COD_COLLECTED" };
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const errors: Record<string,{message:string;status:number}> = {
      ORDER_NOT_FOUND:{message:"Order not found.",status:404},
      ORDER_NOT_DELIVERED:{message:"Confirm COD collection only after the order is delivered.",status:409},
      COD_AMOUNT_MISMATCH:{message:"The COD payment amount does not match the order total. Review the order before confirming.",status:409},
      USE_REMITTANCE:{message:"This order was shipped by courier. Record its COD through Finance → COD remittances with the bank UTR.",status:409},
      COD_PAYMENT_NOT_FOUND:{message:"COD payment record not found.",status:404},
      COD_ALREADY_RECONCILED:{message:"This COD payment has already been reconciled or changed.",status:409},
      DEMO_ORDER:{message:"Demo orders are read-only.",status:409},
    };
    const known=errors[reason]; if(!known) console.error("COD reconciliation failed:",error);
    return fail(known?.message ?? "Unable to reconcile COD payment.",known?.status ?? 500);
  }
}
