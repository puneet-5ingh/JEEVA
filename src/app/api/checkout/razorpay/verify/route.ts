import { cookies } from "next/headers";
import { queueOwnerOrderAlert } from "@/lib/order-notifications";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { createOrderTrackingToken } from "@/lib/order-tracking";
import {
  fetchRazorpayPayment,
  verifyRazorpayPaymentSignature,
} from "@/lib/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i),
});

function response(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

function toPaise(value: unknown) {
  return Math.round(Number(value) * 100);
}

function isUniqueError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return response("Invalid payment verification details.", 400);
  }

  const {
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature,
  } = parsed.data;

  try {
    // Verify the cryptographic signature before trusting the payment ID.
    const signatureValid = verifyRazorpayPaymentSignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!signatureValid) {
      return response("Payment signature verification failed.", 400);
    }

    const payment = await db.payment.findUnique({
      where: { providerOrderId: razorpayOrderId },
      include: {
        order: {
          include: {
            items: true,
          },
        },
      },
    });

    if (!payment || payment.provider !== "RAZORPAY") {
      return response("Payment order was not found.", 404);
    }

    // Idempotent response: a verified payment must never deduct stock twice.
    if (payment.status === "CAPTURED") {
      if (payment.providerPaymentId !== razorpayPaymentId) {
        return response("This order is already linked to another payment.", 409);
      }

      return NextResponse.json({
        ok: true,
        alreadyVerified: true,
        orderNumber: payment.order.orderNumber,
        paymentStatus: "CAPTURED",
        orderStatus: payment.order.status,
        trackingToken: createOrderTrackingToken(payment.order.id, payment.order.placedAt),
      });
    }

    if (payment.status !== "CREATED" && payment.status !== "PROCESSING") {
      return response("This payment cannot be verified in its current state.", 409);
    }

    // Independently fetch the payment from Razorpay.
    const gatewayPayment = await fetchRazorpayPayment(razorpayPaymentId);

    if (
      gatewayPayment.order_id !== razorpayOrderId ||
      gatewayPayment.amount !== toPaise(payment.amount) ||
      gatewayPayment.currency !== payment.currency ||
      gatewayPayment.currency !== "INR"
    ) {
      return response("Payment details do not match this order.", 400);
    }

    if (
      gatewayPayment.status !== "captured" ||
      gatewayPayment.captured !== true
    ) {
      return response(
        "Payment has not been captured yet. Please wait and check your payment status.",
        409,
      );
    }

    const cartToken = (await cookies()).get("jeeva_cart")?.value;
    const variantIds = payment.order.items.map((item) => item.variantId);

    const result = await db.$transaction(
      async (tx) => {
        const currentPayment = await tx.payment.findUnique({
          where: { id: payment.id },
          include: {
            order: {
              include: {
                items: true,
              },
            },
          },
        });

        if (!currentPayment) {
          throw new Error("PAYMENT_RECORD_NOT_FOUND");
        }

        if (currentPayment.status === "CAPTURED") {
          if (currentPayment.providerPaymentId !== razorpayPaymentId) {
            throw new Error("PAYMENT_ALREADY_LINKED");
          }

          return {
            alreadyVerified: true,
            stockIssue: false,
            orderNumber: currentPayment.order.orderNumber,
            orderStatus: currentPayment.order.status,
          };
        }

        if (
          currentPayment.status !== "CREATED" &&
          currentPayment.status !== "PROCESSING"
        ) {
          throw new Error("PAYMENT_NOT_VERIFIABLE");
        }

        // Check every item before changing any inventory.
        let stockIssue = false;

        for (const item of currentPayment.order.items) {
          const variant = await tx.productVariant.findUnique({
            where: { id: item.variantId },
            include: {
              product: {
                include: { category: true },
              },
            },
          });

          if (
            !variant ||
            !variant.isActive ||
            variant.product.status !== "ACTIVE" ||
            variant.product.deletedAt !== null ||
            !variant.product.category.isActive ||
            variant.stock < item.quantity
          ) {
            stockIssue = true;
            break;
          }
        }

        // Razorpay has already captured the money. Record that fact even
        // if inventory has changed and the order needs owner intervention.
        await tx.payment.update({
          where: { id: currentPayment.id },
          data: {
            status: "CAPTURED",
            providerPaymentId: razorpayPaymentId,
            signatureVerifiedAt: new Date(),
            capturedAt: new Date(),
          },
        });

        if (stockIssue) {
          await tx.order.update({
            where: { id: currentPayment.orderId },
            data: {
              history: {
                create: {
                  status: currentPayment.order.status,
                  note: "Online payment captured, but stock availability needs owner review. Do not dispatch until resolved.",
                  source: "razorpay",
                },
              },
            },
          });

          await tx.notification.create({
            data: {
              audience: "OWNER",
              channel: "IN_APP",
              type: "RAZORPAY_STOCK_REVIEW",
              title: "Paid order needs stock review",
              body: `Payment captured for ${currentPayment.order.orderNumber}, but one or more items need stock review. Do not dispatch yet.`,
              data: {
                orderId: currentPayment.orderId,
                orderNumber: currentPayment.order.orderNumber,
                paymentId: currentPayment.id,
                providerPaymentId: razorpayPaymentId,
              },
              dedupeKey: `razorpay-stock-review-${currentPayment.id}`,
            },
          });

          await queueOwnerOrderAlert(tx, { type: "RAZORPAY_STOCK_REVIEW", title: "Paid JEEVA order needs stock review", body: "Payment captured for " + currentPayment.order.orderNumber + ", but stock needs owner review. Do not dispatch.", dedupeKey: "owner-razorpay-stock-review-" + currentPayment.id, data: { orderId: currentPayment.orderId, orderNumber: currentPayment.order.orderNumber, paymentId: currentPayment.id, providerPaymentId: razorpayPaymentId } });

          return {
            alreadyVerified: false,
            stockIssue: true,
            orderNumber: currentPayment.order.orderNumber,
            orderStatus: currentPayment.order.status,
          };
        }

        // Deduct stock with a conditional update to prevent overselling.
        for (const item of currentPayment.order.items) {
          const update = await tx.productVariant.updateMany({
            where: {
              id: item.variantId,
              isActive: true,
              stock: { gte: item.quantity },
            },
            data: {
              stock: { decrement: item.quantity },
            },
          });

          if (update.count !== 1) {
            // Roll back the entire transaction. A retry can re-check stock.
            throw new Error("INVENTORY_CHANGED_DURING_PAYMENT");
          }
        }

        await tx.inventoryMovement.createMany({
          data: currentPayment.order.items.map((item) => ({
            variantId: item.variantId,
            delta: -item.quantity,
            reason: "ORDER_PLACED",
            orderId: currentPayment.orderId,
          })),
        });

        await tx.order.update({
          where: { id: currentPayment.orderId },
          data: {
            status: "CONFIRMED",
            history: {
              create: {
                status: "CONFIRMED",
                note: "Razorpay payment verified and inventory deducted.",
                source: "razorpay",
              },
            },
          },
        });

        // Match COD checkout: split prepaid orders into internal parcels by
        // supplier + pickup address, preserving a single customer-facing order.
        const persistedItems = await tx.orderItem.findMany({
          where: { orderId: currentPayment.orderId },
          select: {
            id: true,
            sellerId: true,
            quantity: true,
            pickupAddressSnapshot: true,
          },
        });
        const parcelGroups = new Map<string, {
          sellerId: string | null;
          pickupAddressId: string | null;
          pickupAddressSnapshot: object | null;
          orderItemIds: string[];
        }>();

        for (const item of persistedItems) {
          const snapshot =
            item.pickupAddressSnapshot &&
            typeof item.pickupAddressSnapshot === "object" &&
            !Array.isArray(item.pickupAddressSnapshot)
              ? item.pickupAddressSnapshot as Record<string, unknown>
              : null;
          const pickupAddressId =
            snapshot && typeof snapshot.id === "string" ? snapshot.id : null;
          const key = [
            item.sellerId ?? "unassigned-supplier",
            pickupAddressId ?? "unassigned-pickup",
          ].join(":");
          const group = parcelGroups.get(key);
          if (group) {
            group.orderItemIds.push(item.id);
          } else {
            parcelGroups.set(key, {
              sellerId: item.sellerId,
              pickupAddressId,
              pickupAddressSnapshot: snapshot,
              orderItemIds: [item.id],
            });
          }
        }

        for (const parcel of parcelGroups.values()) {
          await tx.shipment.create({
            data: {
              orderId: currentPayment.orderId,
              sellerId: parcel.sellerId,
              pickupAddressId: parcel.pickupAddressId,
              pickupAddressSnapshot: parcel.pickupAddressSnapshot ?? undefined,
              items: {
                create: parcel.orderItemIds.map((orderItemId) => ({
                  orderItemId,
                  quantity: persistedItems.find((item) => item.id === orderItemId)?.quantity ?? 0,
                })),
              },
            },
          });
        }

        await tx.notification.create({
          data: {
            audience: "OWNER",
            channel: "IN_APP",
            type: "RAZORPAY_ORDER_PAID",
            title: "New prepaid order received",
            body: `Payment received for order ${currentPayment.order.orderNumber}.`,
            data: {
              orderId: currentPayment.orderId,
              orderNumber: currentPayment.order.orderNumber,
              paymentId: currentPayment.id,
              providerPaymentId: razorpayPaymentId,
            },
            dedupeKey: `razorpay-paid-${currentPayment.id}`,
          },
        });

        await queueOwnerOrderAlert(tx, { type: "RAZORPAY_ORDER_PAID", title: "New JEEVA prepaid order", body: "Payment received for order " + currentPayment.order.orderNumber + ". Total: INR " + Number(currentPayment.order.grandTotal).toFixed(2) + ".", dedupeKey: "owner-razorpay-paid-" + currentPayment.id, data: { orderId: currentPayment.orderId, orderNumber: currentPayment.order.orderNumber, paymentId: currentPayment.id, providerPaymentId: razorpayPaymentId } });

        // Remove only the purchased variants from this guest cart.
        // Other items added after checkout started remain untouched.
        if (cartToken && variantIds.length > 0) {
          const cart = await tx.cart.findUnique({
            where: { guestToken: cartToken },
            select: { id: true },
          });

          if (cart) {
            await tx.cartItem.deleteMany({
              where: {
                cartId: cart.id,
                variantId: { in: variantIds },
              },
            });
          }
        }

        return {
          alreadyVerified: false,
          stockIssue: false,
          orderNumber: currentPayment.order.orderNumber,
          orderStatus: "CONFIRMED",
        };
      },
      {
        isolationLevel: "Serializable",
        maxWait: 10000,
        timeout: 20000,
      },
    );

    if (result.stockIssue) {
      return NextResponse.json(
        {
          ok: true,
          paymentStatus: "CAPTURED",
          orderStatus: result.orderStatus,
          orderNumber: result.orderNumber,
          needsReview: true,
          trackingToken: createOrderTrackingToken(payment.order.id, payment.order.placedAt),
          message:
            "Payment received. Your order needs a stock review before confirmation. Please contact JEEVA support.",
        },
        { status: 200 },
      );
    }

    return NextResponse.json({
      ok: true,
      alreadyVerified: result.alreadyVerified,
      trackingToken: createOrderTrackingToken(payment.order.id, payment.order.placedAt),
      paymentStatus: "CAPTURED",
      orderStatus: result.orderStatus,
      orderNumber: result.orderNumber,
      message: "Payment verified and order confirmed successfully.",
    });
  } catch (error) {
    if (error instanceof Error) {
      const messages: Record<string, string> = {
        RAZORPAY_NOT_CONFIGURED: "Online payment verification is not configured.",
        RAZORPAY_PAYMENT_LOOKUP_FAILED: "Unable to confirm payment with Razorpay. Please retry.",
        INVALID_RAZORPAY_PAYMENT_ID: "Invalid Razorpay payment reference.",
        INVALID_RAZORPAY_PAYMENT_RESPONSE: "Razorpay returned an invalid payment response.",
        PAYMENT_RECORD_NOT_FOUND: "Payment record was not found.",
        PAYMENT_ALREADY_LINKED: "This order is already linked to another payment.",
        PAYMENT_NOT_VERIFIABLE: "This payment is no longer eligible for verification.",
        INVENTORY_CHANGED_DURING_PAYMENT:
          "Payment was received, but inventory changed during confirmation. Please contact support.",
      };

      const knownMessage = messages[error.message];

      if (knownMessage) {
        return response(knownMessage, 409);
      }
    }

    if (isUniqueError(error)) {
      return response(
        "This payment is already being processed. Please check your order status.",
        409,
      );
    }

    console.error("Razorpay payment verification error:", error);

    return response(
      "Unable to complete payment verification. Please contact support before retrying payment.",
      500,
    );
  }
}

