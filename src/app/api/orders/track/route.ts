import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyOrderTrackingToken } from "@/lib/order-tracking";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token");

    if (!token) {
      return json({ ok: false, error: "Tracking token is required." }, 400);
    }

    const verified = verifyOrderTrackingToken(token);

    if (!verified) {
      return json(
        { ok: false, error: "This tracking link is invalid or has expired." },
        401,
      );
    }

    const order = await db.order.findUnique({
      where: { id: verified.orderId },
      select: {
        orderNumber: true,
        status: true,
        placedAt: true,
        estimatedDeliveryAt: true,
        items: {
          select: {
            titleSnapshot: true,
            quantity: true,
            sizeSnapshot: true,
            colorSnapshot: true,
            lineTotal: true,
          },
        },
        payments: {
          select: {
            method: true,
            status: true,
            amount: true,
            currency: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        shipments: {
          select: {
            courier: true,
            trackingNumber: true,
            trackingUrl: true,
            status: true,
            estimatedDeliveryAt: true,
            shippedAt: true,
            deliveredAt: true,
            createdAt: true,
            events: {
              select: {
                status: true,
                location: true,
                note: true,
                occurredAt: true,
              },
              orderBy: { occurredAt: "asc" },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        history: {
          select: {
            status: true,
            note: true,
            createdAt: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!order) {
      return json({ ok: false, error: "Order not found." }, 404);
    }

    return json({
      ok: true,
      order: {
        orderNumber: order.orderNumber,
        status: order.status,
        placedAt: order.placedAt,
        estimatedDeliveryAt: order.estimatedDeliveryAt,
        items: order.items.map((item) => ({
          title: item.titleSnapshot,
          quantity: item.quantity,
          size: item.sizeSnapshot,
          color: item.colorSnapshot,
          lineTotal: Number(item.lineTotal),
        })),
        payment: order.payments[0]
          ? {
              method: order.payments[0].method,
              status: order.payments[0].status,
              amount: Number(order.payments[0].amount),
              currency: order.payments[0].currency,
            }
          : null,
        shipment: order.shipments[0]
          ? {
              courier: order.shipments[0].courier,
              trackingNumber: order.shipments[0].trackingNumber,
              trackingUrl: order.shipments[0].trackingUrl,
              status: order.shipments[0].status,
              estimatedDeliveryAt:
                order.shipments[0].estimatedDeliveryAt,
              shippedAt: order.shipments[0].shippedAt,
              deliveredAt: order.shipments[0].deliveredAt,
              events: order.shipments[0].events.map((event) => ({
                status: event.status,
                location: event.location,
                note: event.note,
                occurredAt: event.occurredAt,
              })),
            }
          : null,
        history: order.history,
      },
    });
  } catch (error) {
    console.error("Order tracking API error:", error);
    return json(
      { ok: false, error: "Unable to load order tracking right now." },
      500,
    );
  }
}

