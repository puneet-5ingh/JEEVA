import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyOrderTrackingToken } from "@/lib/order-tracking";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function customerSafeNote(note: string | null): string | null {
  if (!note) return null;
  // Only courier-generated events start with "Courier: <label>"; everything in
  // parentheses and every admin/provider note stays internal.
  const match = note.match(/^Courier: ([^()]+?)(?:\s*\(|$)/);
  return match?.[1] ? match[1].trim().slice(0, 160) : null;
}

/** First-mile scans (before the parcel leaves origin) could reveal the supplier's city. */
const FIRST_MILE = new Set(["CREATED", "PICKED_UP"]);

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
            items: {
              select: {
                quantity: true,
                orderItem: {
                  select: {
                    titleSnapshot: true,
                    sizeSnapshot: true,
                    colorSnapshot: true,
                  },
                },
              },
            },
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
          orderBy: { createdAt: "asc" },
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
        shipments: order.shipments.map((shipment) => ({
          courier: shipment.courier,
          trackingNumber: shipment.trackingNumber,
          trackingUrl: shipment.trackingUrl,
          status: shipment.status,
          estimatedDeliveryAt: shipment.estimatedDeliveryAt,
          shippedAt: shipment.shippedAt,
          deliveredAt: shipment.deliveredAt,
          items: shipment.items.map((entry) => ({
            title: entry.orderItem.titleSnapshot,
            quantity: entry.quantity,
            size: entry.orderItem.sizeSnapshot,
            color: entry.orderItem.colorSnapshot,
          })),
          events: shipment.events.map((event) => ({
            status: event.status,
            location: FIRST_MILE.has(event.status) ? null : event.location,
            // Admin notes and provider bookkeeping (booking ids, NDR actions,
            // review flags) are internal; customers see only courier wording.
            note: customerSafeNote(event.note),
            occurredAt: event.occurredAt,
          })),
        })),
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

