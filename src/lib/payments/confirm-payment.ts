import type { Prisma } from "@prisma/client";
import { queueOwnerOrderAlert } from "@/lib/order-notifications";
import { openSellersForOrder } from "@/lib/seller-orders";
import { defaultWarehouseId, reserveStock, canReserve, hasStockHolds } from "@/lib/inventory/stock-engine";

/**
 * Common internal payment lifecycle: "provider has confirmed the money".
 *
 * Extracted unchanged from the Razorpay verify route so every capture follows
 * share one audited path: mark CAPTURED, re-check stock, deduct inventory,
 * confirm order, split parcels, notify owner, clear purchased cart lines.
 * Must run inside a Serializable transaction. Idempotent: a payment already
 * CAPTURED with the same provider reference returns alreadyVerified.
 */

export type ConfirmProvider = "RAZORPAY";

const LABELS: Record<ConfirmProvider, { source: string; human: string; type: string; dedupe: string }> = {
  // Razorpay keeps its historical notification types and dedupe keys.
  RAZORPAY: { source: "razorpay", human: "Razorpay", type: "RAZORPAY", dedupe: "razorpay" },
};

export type ConfirmResult = {
  alreadyVerified: boolean;
  stockIssue: boolean;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  placedAt: Date;
};

export async function confirmCapturedPayment(
  tx: Prisma.TransactionClient,
  input: {
    paymentRowId: string;
    provider: ConfirmProvider;
    providerPaymentId: string;
    providerStatus?: string;
    cartToken?: string | null;
  },
): Promise<ConfirmResult> {
  const label = LABELS[input.provider];
  const currentPayment = await tx.payment.findUnique({
    where: { id: input.paymentRowId },
    include: { order: { include: { items: true } } },
  });

  if (!currentPayment) throw new Error("PAYMENT_RECORD_NOT_FOUND");
  if (currentPayment.provider !== input.provider) throw new Error("PAYMENT_PROVIDER_MISMATCH");

  const base = {
    orderId: currentPayment.orderId,
    orderNumber: currentPayment.order.orderNumber,
    placedAt: currentPayment.order.placedAt,
  };

  if (currentPayment.status === "CAPTURED") {
    if (currentPayment.providerPaymentId !== input.providerPaymentId) throw new Error("PAYMENT_ALREADY_LINKED");
    return { ...base, alreadyVerified: true, stockIssue: false, orderStatus: currentPayment.order.status };
  }

  if (currentPayment.status !== "CREATED" && currentPayment.status !== "PROCESSING") {
    throw new Error("PAYMENT_NOT_VERIFIABLE");
  }

  // Money can arrive after the order was cancelled (late reconciliation can
  // take days). Record the capture, but never resurrect the order, deduct
  // stock or create parcels: the owner must refund it.
  if (currentPayment.order.status !== "PENDING_CONFIRMATION" && currentPayment.order.status !== "ORDER_PLACED") {
    const capturedAt = new Date();
    await tx.payment.update({
      where: { id: currentPayment.id },
      data: {
        status: "CAPTURED",
        providerPaymentId: input.providerPaymentId,
        signatureVerifiedAt: capturedAt,
        capturedAt,
        lastVerifiedAt: capturedAt,
        ...(input.providerStatus ? { providerStatus: input.providerStatus } : {}),
      },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId: currentPayment.orderId,
        status: currentPayment.order.status,
        note: `${label.human} payment captured after the order was ${currentPayment.order.status.toLowerCase().replaceAll("_", " ")}. Order NOT re-opened; refund the customer from the order page.`,
        source: label.source,
      },
    });
    const lateData = { orderId: currentPayment.orderId, orderNumber: currentPayment.order.orderNumber, paymentId: currentPayment.id, providerPaymentId: input.providerPaymentId };
    await tx.notification.create({
      data: {
        audience: "OWNER", channel: "IN_APP", type: `${label.type}_LATE_CAPTURE_REFUND`,
        title: "Payment received for a closed order — refund needed",
        body: `${label.human} confirmed payment for ${currentPayment.order.orderNumber}, but the order is ${currentPayment.order.status}. Refund the customer.`,
        data: lateData, dedupeKey: `${label.dedupe}-late-capture-${currentPayment.id}`,
      },
    });
    await queueOwnerOrderAlert(tx, {
      type: `${label.type}_LATE_CAPTURE_REFUND`,
      title: "JEEVA: payment received for a closed order",
      body: "Payment confirmed for " + currentPayment.order.orderNumber + " after it was " + currentPayment.order.status + ". Refund required.",
      dedupeKey: `owner-${label.dedupe}-late-capture-` + currentPayment.id,
      data: lateData,
    });
    return { ...base, alreadyVerified: false, stockIssue: true, orderStatus: currentPayment.order.status };
  }

  // Stock is held at checkout. If that hold has expired, place it again now.
  let stockIssue = false;
  // One query for all the order's variants (not one per item).
  const orderVariantIds = [...new Set(currentPayment.order.items.map((item) => item.variantId))];
  const variants = await tx.productVariant.findMany({
    where: { id: { in: orderVariantIds } },
    select: { id: true, isActive: true, product: { select: { status: true, deletedAt: true, category: { select: { isActive: true } } } } },
  });
  const byId = new Map(variants.map((variant) => [variant.id, variant]));
  for (const item of currentPayment.order.items) {
    const variant = byId.get(item.variantId);
    if (
      !variant ||
      !variant.isActive ||
      variant.product.status !== "ACTIVE" ||
      variant.product.deletedAt !== null ||
      !variant.product.category.isActive
    ) {
      stockIssue = true;
      break;
    }
  }
  if (!stockIssue && !(await hasStockHolds(tx, currentPayment.orderId))) {
    const warehouseId = await defaultWarehouseId(tx);
    const lines = currentPayment.order.items.map((item) => ({ variantId: item.variantId, quantity: item.quantity }));
    if (await canReserve(tx, warehouseId, lines)) {
      await reserveStock(tx, { orderId: currentPayment.orderId, warehouseId, lines, expiresAt: null, idempotencyKey: `capture:${currentPayment.orderId}` });
    } else {
      stockIssue = true;
    }
  }

  const now = new Date();
  // The provider has already confirmed the money. Record that fact even if
  // inventory has changed and the order needs owner intervention.
  await tx.payment.update({
    where: { id: currentPayment.id },
    data: {
      status: "CAPTURED",
      providerPaymentId: input.providerPaymentId,
      signatureVerifiedAt: now,
      capturedAt: now,
      lastVerifiedAt: now,
      ...(input.providerStatus ? { providerStatus: input.providerStatus } : {}),
    },
  });

  const notifyData = {
    orderId: currentPayment.orderId,
    orderNumber: currentPayment.order.orderNumber,
    paymentId: currentPayment.id,
    providerPaymentId: input.providerPaymentId,
  };

  if (stockIssue) {
    await tx.order.update({
      where: { id: currentPayment.orderId },
      data: {
        history: {
          create: {
            status: currentPayment.order.status,
            note: "Online payment captured, but stock availability needs owner review. Do not dispatch until resolved.",
            source: label.source,
          },
        },
      },
    });
    await tx.notification.create({
      data: {
        audience: "OWNER",
        channel: "IN_APP",
        type: `${label.type}_STOCK_REVIEW`,
        title: "Paid order needs stock review",
        body: `Payment captured for ${currentPayment.order.orderNumber}, but one or more items need stock review. Do not dispatch yet.`,
        data: notifyData,
        dedupeKey: `${label.dedupe}-stock-review-${currentPayment.id}`,
      },
    });
    await queueOwnerOrderAlert(tx, {
      type: `${label.type}_STOCK_REVIEW`,
      title: "Paid JEEVA order needs stock review",
      body: "Payment captured for " + currentPayment.order.orderNumber + ", but stock needs owner review. Do not dispatch.",
      dedupeKey: `owner-${label.dedupe}-stock-review-` + currentPayment.id,
      data: notifyData,
    });
    return { ...base, alreadyVerified: false, stockIssue: true, orderStatus: currentPayment.order.status };
  }


  await tx.order.update({
    where: { id: currentPayment.orderId },
    data: {
      status: "CONFIRMED",
      history: {
        create: {
          status: "CONFIRMED",
          note: `${label.human} payment verified and inventory deducted.`,
          source: label.source,
        },
      },
    },
  });

  // Match COD checkout: split prepaid orders into internal parcels by
  // supplier + pickup address, preserving a single customer-facing order.
  const persistedItems = await tx.orderItem.findMany({
    where: { orderId: currentPayment.orderId },
    select: { id: true, sellerId: true, quantity: true, pickupAddressSnapshot: true },
  });
  const parcelGroups = new Map<string, {
    sellerId: string | null;
    pickupAddressId: string | null;
    pickupAddressSnapshot: object | null;
    orderItemIds: string[];
  }>();
  for (const item of persistedItems) {
    const snapshot =
      item.pickupAddressSnapshot && typeof item.pickupAddressSnapshot === "object" && !Array.isArray(item.pickupAddressSnapshot)
        ? item.pickupAddressSnapshot as Record<string, unknown>
        : null;
    const pickupAddressId = snapshot && typeof snapshot.id === "string" ? snapshot.id : null;
    const key = [item.sellerId ?? "unassigned-supplier", pickupAddressId ?? "unassigned-pickup"].join(":");
    const group = parcelGroups.get(key);
    if (group) {
      group.orderItemIds.push(item.id);
    } else {
      parcelGroups.set(key, { sellerId: item.sellerId, pickupAddressId, pickupAddressSnapshot: snapshot, orderItemIds: [item.id] });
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

  await openSellersForOrder(tx, { orderId: currentPayment.orderId, orderNumber: currentPayment.order.orderNumber });

  await tx.notification.create({
    data: {
      audience: "OWNER",
      channel: "IN_APP",
      type: `${label.type}_ORDER_PAID`,
      title: "New prepaid order received",
      body: `Payment received for order ${currentPayment.order.orderNumber}.`,
      data: notifyData,
      dedupeKey: `${label.dedupe}-paid-${currentPayment.id}`,
    },
  });
  await queueOwnerOrderAlert(tx, {
    type: `${label.type}_ORDER_PAID`,
    title: "New JEEVA prepaid order",
    body: "Payment received for order " + currentPayment.order.orderNumber + ". Total: INR " + Number(currentPayment.order.grandTotal).toFixed(2) + ".",
    dedupeKey: `owner-${label.dedupe}-paid-` + currentPayment.id,
    data: notifyData,
  });

  // Remove only the purchased variants from this guest cart.
  const variantIds = currentPayment.order.items.map((item) => item.variantId);
  if (input.cartToken && variantIds.length > 0) {
    const cart = await tx.cart.findUnique({ where: { guestToken: input.cartToken }, select: { id: true } });
    if (cart) {
      await tx.cartItem.deleteMany({ where: { cartId: cart.id, variantId: { in: variantIds } } });
    }
  }

  return { ...base, alreadyVerified: false, stockIssue: false, orderStatus: "CONFIRMED" };
}

export const CONFIRM_TX_OPTIONS = { isolationLevel: "Serializable" as const, maxWait: 10000, timeout: 20000 };
