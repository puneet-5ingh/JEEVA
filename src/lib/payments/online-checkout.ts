import { commissionFieldsFor } from "@/lib/seller-commission";
import { randomUUID } from "node:crypto";
import { defaultWarehouseId, reserveStock } from "@/lib/inventory/stock-engine";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { estimateDelivery } from "@/lib/delivery";
import { resolveActiveGateway } from "@/lib/payments/gateway-service";
import { createPaymentStatusToken } from "@/lib/payments/status-token";
import { rateLimit, clientKey } from "@/lib/rate-limit";
import { isSameOriginRequest } from "@/lib/request-origin";
import { codeMessage, findSellerCode, priceCart, splitWaivedShipping } from "@/lib/pricing";

/**
 * Gateway-agnostic online checkout creation.
 *
 * The browser NEVER names a provider. The server resolves the SUPER_ADMIN's
 * active gateway from the database, refuses to fall back if it is not ready,
 * creates the provider session with a server-calculated amount, then writes
 * the PENDING_CONFIRMATION order + CREATED payment row.
 */
export const onlineCheckoutSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(10).max(20),
  line1: z.string().trim().min(3).max(180),
  line2: z.string().trim().max(180).optional().default(""),
  landmark: z.string().trim().max(120).optional().default(""),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/),
  shippingMethodId: z.string().min(1).max(100),
  idempotencyKey: z.string().min(8).max(120),
  // Seller offer codes only; JEEVA store coupons stay Cash on Delivery only.
  couponCode: z.string().trim().max(40).optional(),
});

export type OnlineCheckoutInput = z.infer<typeof onlineCheckoutSchema>;

function toPaise(value: unknown) {
  return Math.round(Number(value) * 100);
}
function fromPaise(value: number) {
  return value / 100;
}
function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}
function isUniqueError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

const KNOWN_ERRORS: Record<string, { message: string; status: number }> = {
  PRODUCT_UNAVAILABLE: { message: "A product in your bag is no longer available.", status: 409 },
  INSUFFICIENT_STOCK: { message: "A product in your bag has insufficient stock. Please update your bag.", status: 409 },
  INVALID_PRODUCT_PRICE: { message: "A product has an invalid price. Please contact support.", status: 409 },
  INVALID_ORDER_TOTAL: { message: "Unable to calculate the order total.", status: 400 },
  CHECKOUT_ALREADY_CREATED: { message: "This checkout has already been started. Please refresh and try again.", status: 409 },
  // Razorpay
  RAZORPAY_NOT_CONFIGURED: { message: "Online payments are not configured yet.", status: 503 },
  RAZORPAY_ORDER_CREATION_FAILED: { message: "The payment gateway could not create your payment order. Please try again.", status: 502 },
  INVALID_RAZORPAY_AMOUNT: { message: "Invalid payment amount.", status: 400 },
  INVALID_RAZORPAY_RECEIPT: { message: "Invalid payment reference.", status: 400 },
  INVALID_RAZORPAY_RESPONSE: { message: "The payment gateway returned an invalid response.", status: 502 },
};

type ExistingPayment = { providerOrderId: string | null; status: string; amount: { toString(): string }; currency: string; providerCheckoutUrl: string | null; provider: string };

async function respondForDuplicate(order: {
  id: string;
  orderNumber: string;
  grandTotal: { toString(): string };
  estimatedDeliveryAt: Date | null;
  payments: ExistingPayment[];
}) {
  const payment = order.payments[0];
  if (!payment?.providerOrderId) {
    return errorResponse("This checkout is already being processed. Please refresh and try again.", 409);
  }
  const response: Record<string, unknown> = {
    ok: true,
    duplicate: true,
    gateway: payment.provider,
    orderNumber: order.orderNumber,
    total: Number(order.grandTotal),
    estimatedDeliveryAt: order.estimatedDeliveryAt,
    paymentStatus: payment.status,
    statusToken: createPaymentStatusToken(order.orderNumber),
  };
  if (payment.provider === "RAZORPAY") {
    response.razorpay = {
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: payment.providerOrderId,
      amount: toPaise(payment.amount),
      currency: payment.currency,
    };
  } else {
    return errorResponse("This checkout is already being processed. Please refresh and try again.", 409);
  }
  return NextResponse.json(response);
}

export async function createOnlineCheckout(request: Request, rawBody: unknown) {
  const limit = rateLimit(`checkout:online:${clientKey(request)}`, 20, 60_000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many checkout attempts. Please wait a moment." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }
  if (!isSameOriginRequest(request)) {
    return errorResponse("Request origin could not be verified.", 403);
  }

  const parsed = onlineCheckoutSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid checkout details.", 400);
  }

  const customer = await getCustomerSession();
  const input = parsed.data;
  const email = input.email.toLowerCase();
  const cartToken = (await cookies()).get("jeeva_cart")?.value;
  if (!cartToken) return errorResponse("Your shopping bag is empty.", 400);

  try {
    const previousOrder = await db.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: {
        id: true,
        orderNumber: true,
        grandTotal: true,
        estimatedDeliveryAt: true,
        payments: {
          where: { provider: "RAZORPAY" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { providerOrderId: true, status: true, amount: true, currency: true, providerCheckoutUrl: true, provider: true },
        },
      },
    });
    // A retry of an attempt that already exists continues with ITS gateway,
    // even if the owner switched gateways in between.
    if (previousOrder) return respondForDuplicate(previousOrder);
  } catch (error) {
    console.error("Online checkout duplicate lookup failed:", error);
    return errorResponse("Unable to start online payment. Please try again.", 500);
  }

  // Server-side gateway resolution. Never read a provider from the request.
  const resolved = await resolveActiveGateway();
  if (!resolved.ok) return errorResponse(resolved.message, 503);

  try {

    const cart = await db.cart.findUnique({
      where: { guestToken: cartToken },
      include: {
        items: {
          where: { savedForLater: false },
          include: {
            variant: { include: { product: { include: { category: { include: { sellerCommission: true } }, seller: true, pickupAddress: true } } } },
          },
        },
      },
    });
    if (!cart || cart.items.length === 0) return errorResponse("Your shopping bag is empty.", 400);

    const serviceability = await db.pincodeServiceability.findUnique({ where: { pincode: input.pincode } });
    if (!serviceability || !serviceability.isServiceable) {
      return errorResponse("Delivery is not available for this PIN code.", 422);
    }

    const shippingMethod = await db.shippingMethod.findFirst({ where: { id: input.shippingMethodId, isActive: true } });
    if (!shippingMethod) return errorResponse("The selected delivery option is no longer available.", 422);

    const sellerCode = input.couponCode ? await findSellerCode(input.couponCode) : null;
    if (input.couponCode && !sellerCode) return errorResponse("JEEVA coupons apply to Cash on Delivery only. Remove the coupon or choose Cash on Delivery.", 422);
    if (sellerCode && !sellerCode.running) return errorResponse(`${sellerCode.code} is not active right now.`, 422);
    // Same engine as the cart, quote and COD: deals and approved seller offers (lowest price wins).
    const priced = await priceCart(cart.items.map((item) => ({
      productId: item.variant.product.id,
      sellerId: item.variant.product.sellerId,
      basePaise: toPaise(item.variant.price ?? item.variant.product.price),
      quantity: item.quantity,
    })), { code: sellerCode ? sellerCode.code : null });
    if (sellerCode) {
      const result = priced.code ?? { status: "NOT_IN_BAG" as const, title: sellerCode.title, minOrderPaise: 0 };
      if (result.status !== "APPLIED") return errorResponse(codeMessage(sellerCode.code, result), 422);
    }
    let subtotalPaise = 0;
    const pricedItems = cart.items.map((item, index) => {
      const variant = item.variant;
      const product = variant.product;
      if (!variant.isActive || product.status !== "ACTIVE" || product.deletedAt !== null || !product.category.isActive) {
        throw new Error("PRODUCT_UNAVAILABLE");
      }
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || variant.stock < item.quantity) {
        throw new Error("INSUFFICIENT_STOCK");
      }
      const line = priced.lines[index]!;
      const unitPricePaise = line.unitPricePaise;
      if (!Number.isSafeInteger(unitPricePaise) || unitPricePaise <= 0) throw new Error("INVALID_PRODUCT_PRICE");
      const lineTotalPaise = unitPricePaise * item.quantity;
      if (!Number.isSafeInteger(lineTotalPaise)) throw new Error("INVALID_ORDER_TOTAL");
      subtotalPaise += lineTotalPaise;
      const commission = commissionFieldsFor(product);
      return {
        productId: product.id,
        variantId: variant.id,
        sellerId: product.sellerId,
        sellerNameSnapshot: product.seller?.name ?? null,
        settlementModeSnapshot: product.seller?.settlementMode ?? null,
        sellerBusinessNameSnapshot: product.seller?.businessName ?? null,
        sellerCostPriceSnapshot: product.sellerCostPrice,
        commissionTypeSnapshot: commission.commissionType,
        commissionValueSnapshot: commission.commissionValue,
        pickupAddressSnapshot: product.pickupAddress ? { id: product.pickupAddress.id, label: product.pickupAddress.label, contactName: product.pickupAddress.contactName, phone: product.pickupAddress.phone, line1: product.pickupAddress.line1, line2: product.pickupAddress.line2, landmark: product.pickupAddress.landmark, city: product.pickupAddress.city, state: product.pickupAddress.state, pincode: product.pickupAddress.pincode, country: product.pickupAddress.country, gstin: product.pickupAddress.gstin } : undefined,
        titleSnapshot: product.title,
        skuSnapshot: variant.sku,
        sizeSnapshot: variant.size,
        colorSnapshot: variant.colorName,
        unitPrice: fromPaise(unitPricePaise),
        quantity: item.quantity,
        discountAmount: 0,
        taxAmount: 0,
        lineTotal: fromPaise(lineTotalPaise),
        listPriceSnapshot: fromPaise(line.basePaise),
        promotionIdSnapshot: line.offerId,
        offerTitleSnapshot: line.offerTitle,
        sellerOfferDiscount: fromPaise(line.sellerPriceDiscountPaise),
        lineTotalPaise,
      };
    });

    const freeAbove = shippingMethod.freeAbove === null ? null : toPaise(shippingMethod.freeAbove);
    const chargedShippingPaise = freeAbove !== null && subtotalPaise >= freeAbove ? 0 : toPaise(shippingMethod.price);
    // A seller free-shipping offer covering the whole bag waives delivery; the sellers fund it.
    const waivedShippingPaise = priced.freeShippingOffers.length > 0 ? chargedShippingPaise : 0;
    const shippingPaise = chargedShippingPaise - waivedShippingPaise;
    const waiverShares = splitWaivedShipping(pricedItems, waivedShippingPaise);
    const orderItems = pricedItems.map(({ lineTotalPaise: _lineTotalPaise, ...item }, index) => ({ ...item, sellerShippingWaiver: fromPaise(waiverShares[index] ?? 0) }));
    const grandTotalPaise = subtotalPaise + shippingPaise;
    if (!Number.isSafeInteger(grandTotalPaise) || grandTotalPaise <= 0) return errorResponse("Invalid order total.", 400);

    const minDays = serviceability.etaDays ?? shippingMethod.minDays;
    const maxDays = Math.max(minDays, shippingMethod.maxDays);
    const delivery = estimateDelivery(new Date(), minDays, maxDays);
    const orderNumber = `JV-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`;

    const appUrl = (process.env.APP_URL ?? "").replace(/\/+$/, "");
    const statusToken = createPaymentStatusToken(orderNumber);
    // Return page only reads status; it never marks anything paid.
    const returnUrl = `${appUrl}/checkout/return?ref=${encodeURIComponent(statusToken)}`;

    // Amount is always the server-calculated one.
    const session = await resolved.gateway.createSession({
      orderNumber,
      amountPaise: grandTotalPaise,
      idempotencyKey: input.idempotencyKey,
      returnUrl,
    });

    const address = {
      fullName: input.fullName, email, phone: input.phone, line1: input.line1, line2: input.line2,
      landmark: input.landmark, city: input.city, state: input.state, pincode: input.pincode, country: "India",
    };

    const order = await db.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true } });
      if (existing) throw new Error("CHECKOUT_ALREADY_CREATED");

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          userId: customer?.id ?? null,
          guestEmail: email,
          email,
          phone: input.phone,
          status: "PENDING_CONFIRMATION",
          subtotal: fromPaise(subtotalPaise),
          discountTotal: 0,
          shippingTotal: fromPaise(shippingPaise),
          taxTotal: 0,
          codFee: 0,
          grandTotal: fromPaise(grandTotalPaise),
          shippingMethodName: shippingMethod.name,
          paymentMethodLabel: session.gateway,
          shippingAddress: address,
          estimatedDeliveryAt: delivery.latest,
          idempotencyKey: input.idempotencyKey,
          items: { create: orderItems },
          payments: {
            create: {
              provider: session.gateway,
              method: "online",
              status: "CREATED",
              amount: fromPaise(grandTotalPaise),
              currency: "INR",
              providerOrderId: session.providerOrderId,
              providerStatus: session.providerStatus,
              idempotencyKey: `${session.gateway.toLowerCase()}-${input.idempotencyKey}`,
            },
          },
          history: {
            create: {
              status: "PENDING_CONFIRMATION",
              note: `Order created; awaiting verified ${resolved.label} payment.`,
              source: "system",
            },
          },
        },
        select: { id: true, orderNumber: true, grandTotal: true, estimatedDeliveryAt: true },
      });

      const onlineWarehouseId = await defaultWarehouseId(tx);
      await reserveStock(tx, {
        orderId: createdOrder.id,
        warehouseId: onlineWarehouseId,
        lines: orderItems.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        idempotencyKey: `online-checkout:${createdOrder.id}`,
      });

      if (customer) {
        const existingAddress = await tx.address.findFirst({
          where: { userId: customer.id, line1: input.line1, pincode: input.pincode, phone: input.phone },
          select: { id: true },
        });
        if (!existingAddress) {
          const hasAddress = await tx.address.count({ where: { userId: customer.id } });
          await tx.address.create({
            data: {
              userId: customer.id, fullName: input.fullName, phone: input.phone,
              line1: input.line1, line2: input.line2 || null, landmark: input.landmark || null,
              city: input.city, state: input.state, pincode: input.pincode, isDefault: hasAddress === 0,
            },
          });
        }
      }
      return createdOrder;
    });

    return NextResponse.json({
      ok: true,
      duplicate: false,
      gateway: session.gateway,
      orderNumber: order.orderNumber,
      total: Number(order.grandTotal),
      estimatedDeliveryAt: order.estimatedDeliveryAt,
      statusToken,
      razorpay: session.client,
      paymentStatus: "CREATED",
    });
  } catch (error) {
    if (error instanceof Error) {
      const known = KNOWN_ERRORS[error.message];
      if (known) return errorResponse(known.message, known.status);
    }
    if (isUniqueError(error)) {
      const duplicate = await db.order.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: {
          id: true, orderNumber: true, grandTotal: true, estimatedDeliveryAt: true,
          payments: { where: { provider: "RAZORPAY" }, orderBy: { createdAt: "desc" }, take: 1,
            select: { providerOrderId: true, status: true, amount: true, currency: true, providerCheckoutUrl: true, provider: true } },
        },
      });
      if (duplicate) return respondForDuplicate(duplicate);
    }
    console.error("Online checkout creation error:", error);
    return errorResponse("Unable to start online payment. Please try again.", 500);
  }
}
