import { commissionFieldsFor } from "@/lib/seller-commission";
import { randomUUID } from "crypto";
import { defaultWarehouseId, reserveStock } from "@/lib/inventory/stock-engine";
import { queueOwnerOrderAlert } from "@/lib/order-notifications";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { claimCouponUse, resolveCoupon } from "@/lib/coupon-service";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { estimateDelivery } from "@/lib/delivery";
import { createOrderTrackingToken } from "@/lib/order-tracking";
import { codIdentifier, COD_OTP_TTL_MINUTES, generateCodOtp, hashCodOtp, requiresCodVerification } from "@/lib/cod/verification";
import { sendCodConfirmationEmail, sendOtpOwnerCopy } from "@/lib/customer-verification-email";
import { codeMessage, findSellerCode, priceCart, splitWaivedShipping } from "@/lib/pricing";

class CouponError extends Error {}

export const runtime = "nodejs";

const placeOrderSchema = z.object({
  idempotencyKey: z.string().uuid(),
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().regex(/^[6-9][0-9]{9}$/),
  line1: z.string().trim().min(3).max(180),
  line2: z.string().trim().max(180).optional().default(""),
  landmark: z.string().trim().max(120).optional().default(""),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/),
  shippingMethodId: z.string().min(1).max(100),
  paymentMethod: z.literal("COD"),
  couponCode: z.string().trim().max(40).optional(),
});

function toPaise(value: unknown) {
  return Math.round(Number(value) * 100);
}

function fromPaise(value: number) {
  return Number((value / 100).toFixed(2));
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  const customer = await getCustomerSession();
  const parsed = placeOrderSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return errorResponse(
      parsed.error.issues[0]?.message ??
        "Please check your checkout details.",
      400,
    );
  }

  const input = parsed.data;
  const email = input.email.toLowerCase();
  const cartToken = (await cookies()).get("jeeva_cart")?.value;

  if (!cartToken) {
    return errorResponse("Your shopping bag is empty.", 400);
  }

  try {
    // A retry with the same key must return the original order.
    const previousOrder = await db.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: {
        id: true,
        placedAt: true,
        orderNumber: true,
        grandTotal: true,
        estimatedDeliveryAt: true,
      },
    });

    if (previousOrder) {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        id: previousOrder.id,
        placedAt: previousOrder.placedAt,
        orderNumber: previousOrder.orderNumber,
        total: Number(previousOrder.grandTotal),
        estimatedDeliveryAt: previousOrder.estimatedDeliveryAt,
        trackingToken: createOrderTrackingToken(
          previousOrder.id,
          previousOrder.placedAt,
        ),
      });
    }

    const result = await db.$transaction(async (tx) => {
      const existingOrder = await tx.order.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: {
          id: true,
          placedAt: true,
          orderNumber: true,
          grandTotal: true,
          estimatedDeliveryAt: true,
        },
      });

      if (existingOrder) {
        return {
          duplicate: true,
          id: existingOrder.id,
          placedAt: existingOrder.placedAt,
          orderNumber: existingOrder.orderNumber,
          total: Number(existingOrder.grandTotal),
          estimatedDeliveryAt: existingOrder.estimatedDeliveryAt,
        };
      }

      const cart = await tx.cart.findUnique({
        where: { guestToken: cartToken },
        include: {
          items: {
            where: { savedForLater: false },
            include: {
              variant: {
                include: {
                  product: {
                    include: { category: { include: { sellerCommission: true } }, seller: true, pickupAddress: true },
                  },
                },
              },
            },
          },
        },
      });

      if (!cart || cart.items.length === 0) {
        throw new Error("CART_EMPTY");
      }

      const serviceability = await tx.pincodeServiceability.findUnique({
        where: { pincode: input.pincode },
      });

      if (!serviceability || !serviceability.isServiceable) {
        throw new Error("PINCODE_UNSERVICEABLE");
      }

      if (!serviceability.codAvailable) {
        throw new Error("COD_UNAVAILABLE");
      }

      // Touch the PIN so it moves to the top of the Delivery & policies list.
      // PIN is the primary key, so one PIN can never appear twice.
      await tx.pincodeServiceability.update({
        where: { pincode: input.pincode },
        data: { codAvailable: serviceability.codAvailable },
      });

      const shippingMethod = await tx.shippingMethod.findFirst({
        where: {
          id: input.shippingMethodId,
          isActive: true,
        },
      });

      if (!shippingMethod) {
        throw new Error("SHIPPING_METHOD_UNAVAILABLE");
      }

      let subtotalPaise = 0;

      // A code is either a seller offer code (applied per item, seller-funded) or a JEEVA store coupon.
      const sellerCode = input.couponCode ? await findSellerCode(input.couponCode) : null;
      if (sellerCode && !sellerCode.running) throw new CouponError(`${sellerCode.code} is not active right now.`);
      // Same engine as the cart and quote: deals and approved seller offers (lowest price wins).
      const priced = await priceCart(cart.items.map((item) => ({
        productId: item.variant.product.id,
        sellerId: item.variant.product.sellerId,
        basePaise: toPaise(item.variant.price ?? item.variant.product.price),
        quantity: item.quantity,
      })), { code: sellerCode ? sellerCode.code : null });
      if (sellerCode) {
        const result = priced.code ?? { status: "NOT_IN_BAG" as const, title: sellerCode.title, minOrderPaise: 0 };
        if (result.status !== "APPLIED") throw new CouponError(codeMessage(sellerCode.code, result));
      }
      const orderItems = cart.items.map((item, index) => {
        const variant = item.variant;
        const product = variant.product;

        if (
          !variant.isActive ||
          product.status !== "ACTIVE" ||
          product.deletedAt !== null ||
          !product.category.isActive
        ) {
          throw new Error("PRODUCT_UNAVAILABLE");
        }

        if (!Number.isInteger(item.quantity) || item.quantity < 1) {
          throw new Error("INVALID_CART_QUANTITY");
        }

        if (variant.stock < item.quantity) {
          throw new Error("INSUFFICIENT_STOCK");
        }

        const line = priced.lines[index]!;
        const unitPricePaise = line.unitPricePaise;

        if (!Number.isSafeInteger(unitPricePaise) || unitPricePaise < 0) {
          throw new Error("INVALID_PRODUCT_PRICE");
        }

        const lineTotalPaise = unitPricePaise * item.quantity;
        subtotalPaise += lineTotalPaise;

        return {
          variantId: variant.id,
          productId: product.id,
          sku: variant.sku,
          isDemo: product.isDemo,
          sellerId: product.sellerId,
          sellerName: product.seller?.name ?? null,
          sellerBusinessName: product.seller?.businessName ?? null,
          settlementMode: product.seller?.settlementMode ?? null,
          sellerCostPrice: product.sellerCostPrice,
          ...commissionFieldsFor(product),
          pickupAddress: product.pickupAddress ? { id: product.pickupAddress.id, label: product.pickupAddress.label, contactName: product.pickupAddress.contactName, phone: product.pickupAddress.phone, line1: product.pickupAddress.line1, line2: product.pickupAddress.line2, landmark: product.pickupAddress.landmark, city: product.pickupAddress.city, state: product.pickupAddress.state, pincode: product.pickupAddress.pincode, country: product.pickupAddress.country, gstin: product.pickupAddress.gstin } : null,
          title: product.title,
          size: variant.size,
          colorName: variant.colorName,
          quantity: item.quantity,
          unitPricePaise,
          lineTotalPaise,
          listPricePaise: line.basePaise,
          promotionId: line.offerId,
          offerTitle: line.offerTitle,
          sellerOfferDiscountPaise: line.sellerPriceDiscountPaise,
        };
      });

      const freeAbovePaise =
        shippingMethod.freeAbove === null
          ? null
          : toPaise(shippingMethod.freeAbove);

      const chargedShippingPaise =
        freeAbovePaise !== null && subtotalPaise >= freeAbovePaise
          ? 0
          : toPaise(shippingMethod.price);
      // A seller free-shipping offer covering the whole bag waives delivery; the sellers fund it.
      const waivedShippingPaise = priced.freeShippingOffers.length > 0 ? chargedShippingPaise : 0;
      const baseShippingPaise = chargedShippingPaise - waivedShippingPaise;
      const waiverShares = splitWaivedShipping(orderItems, waivedShippingPaise);

      // Coupon is re-validated inside the transaction with database prices.
      let discountPaise = 0;
      let shippingPaise = baseShippingPaise;
      let couponId: string | null = null;
      if (input.couponCode && !sellerCode) {
        const coupon = await resolveCoupon(tx, {
          code: input.couponCode,
          subtotalPaise,
          shippingPaise: baseShippingPaise,
          userId: customer?.id ?? null,
          email,
        });
        if (!coupon.ok || !coupon.couponId) throw new CouponError(coupon.ok ? "This coupon cannot be applied." : coupon.reason);
        const limit = await tx.coupon.findUnique({ where: { id: coupon.couponId }, select: { usageLimit: true } });
        if (!(await claimCouponUse(tx, coupon.couponId, limit?.usageLimit ?? null))) throw new CouponError("This coupon has just reached its usage limit.");
        discountPaise = coupon.discountPaise;
        shippingPaise = baseShippingPaise - coupon.shippingDiscountPaise;
        couponId = coupon.couponId;
      }

      const grandTotalPaise = subtotalPaise - discountPaise + shippingPaise;
      if (couponId && grandTotalPaise <= 0) {
        throw new CouponError("This coupon cannot cover the full order value. Please use a different coupon.");
      }

      if (
        !Number.isSafeInteger(grandTotalPaise) ||
        grandTotalPaise <= 0
      ) {
        throw new Error("INVALID_ORDER_TOTAL");
      }

      const isDemoOrder = orderItems.every((item) => item.isDemo);

      const minDays = serviceability.etaDays ?? shippingMethod.minDays;
      const maxDays = serviceability.etaDays ?? shippingMethod.maxDays;
      const delivery = estimateDelivery(new Date(), minDays, maxDays);

      // Sellability pre-check. The hold placed after the order is created is the atomic guard.
      // One query for every line (not one per item).
      const wanted = [...new Set(orderItems.map((item) => item.variantId))];
      const sellable = await tx.productVariant.findMany({
        where: {
          id: { in: wanted },
          isActive: true,
          product: { status: "ACTIVE", deletedAt: null, category: { isActive: true } },
        },
        select: { id: true },
      });
      if (sellable.length !== wanted.length) throw new Error("INSUFFICIENT_STOCK");
      const warehouseId = await defaultWarehouseId(tx);

      const orderNumber =
        `JV-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;

      const address = {
        fullName: input.fullName,
        phone: input.phone,
        line1: input.line1,
        line2: input.line2,
        landmark: input.landmark,
        city: input.city,
        state: input.state,
        pincode: input.pincode,
        country: "India",
      };

      const order = await tx.order.create({
        data: {
          orderNumber,
          userId: customer?.id ?? null,
          guestEmail: email,
          email,
          phone: input.phone,
          status: "PENDING_CONFIRMATION",
          subtotal: fromPaise(subtotalPaise),
          discountTotal: fromPaise(discountPaise),
          couponId,
          shippingTotal: fromPaise(shippingPaise),
          // Product prices are GST-inclusive in this project's schema.
          taxTotal: 0,
          codFee: 0,
          grandTotal: fromPaise(grandTotalPaise),
          shippingMethodName: shippingMethod.name,
          paymentMethodLabel: "COD",
          shippingAddress: address,
          estimatedDeliveryAt: delivery.latest,
          idempotencyKey: input.idempotencyKey,
          isDemo: isDemoOrder,
          items: {
            create: orderItems.map((item, index) => ({
              productId: item.productId,
              variantId: item.variantId,
              sellerId: item.sellerId,
              sellerNameSnapshot: item.sellerName,
              settlementModeSnapshot: item.settlementMode,
              sellerBusinessNameSnapshot: item.sellerBusinessName,
              sellerCostPriceSnapshot: item.sellerCostPrice,
              commissionTypeSnapshot: item.commissionType,
              commissionValueSnapshot: item.commissionValue,
              pickupAddressSnapshot: item.pickupAddress ?? undefined,
              titleSnapshot: item.title,
              skuSnapshot: item.sku,
              sizeSnapshot: item.size,
              colorSnapshot: item.colorName,
              unitPrice: fromPaise(item.unitPricePaise),
              quantity: item.quantity,
              discountAmount: 0,
              taxAmount: 0,
              lineTotal: fromPaise(item.lineTotalPaise),
              listPriceSnapshot: fromPaise(item.listPricePaise),
              promotionIdSnapshot: item.promotionId,
              offerTitleSnapshot: item.offerTitle,
              sellerOfferDiscount: fromPaise(item.sellerOfferDiscountPaise),
              sellerShippingWaiver: fromPaise(waiverShares[index] ?? 0),
            })),
          },
          payments: {
            create: {
              provider: "COD",
              method: "cod",
              status: "COD_PENDING",
              amount: fromPaise(grandTotalPaise),
              currency: "INR",
            },
          },
          history: {
            create: {
              status: "PENDING_CONFIRMATION",
              note: "COD order placed by customer.",
              source: "system",
            },
          },
        },
        select: {
          id: true,
          placedAt: true,
          orderNumber: true,
          grandTotal: true,
          estimatedDeliveryAt: true,
        },
      });

      // Attribution only: marks this visitor's recent visit as converted. Never blocks the order.
      const visitorCookie = request.cookies.get("jeeva_visitor")?.value;
      if (visitorCookie && visitorCookie.length >= 8 && visitorCookie.length <= 80) {
        await tx.visitorSession.updateMany({
          where: { visitorId: visitorCookie, converted: false, lastSeenAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
          data: { converted: true, convertedAt: new Date() },
        });
      }

      if (couponId) {
        await tx.couponRedemption.create({ data: { couponId, userId: customer?.id ?? null, orderId: order.id } });
      }

      if (customer) {
        const existingAddress = await tx.address.findFirst({
          where: { userId: customer.id, line1: input.line1, pincode: input.pincode, phone: input.phone },
          select: { id: true },
        });
        if (!existingAddress) {
          const hasAddress = await tx.address.count({ where: { userId: customer.id } });
          await tx.address.create({ data: {
            userId: customer.id, fullName: input.fullName, phone: input.phone,
            line1: input.line1, line2: input.line2 || null, landmark: input.landmark || null,
            city: input.city, state: input.state, pincode: input.pincode, isDefault: hasAddress === 0,
          } });
        }
      }

      // Hold the units for this order. Physical stock leaves the shelf at dispatch.
      // Competing checkouts cannot take the same units: the conditional update rejects the loser.
      await reserveStock(tx, {
        orderId: order.id,
        warehouseId,
        lines: orderItems.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
        expiresAt: null,
        idempotencyKey: `cod-checkout:${order.id}`,
      });

      // Split one customer order into internal parcels by supplier + pickup address.
      // Supplier and pickup details remain server-side and are never returned by customer APIs.
      const persistedItems = await tx.orderItem.findMany({
        where: { orderId: order.id },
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

      for (const persistedItem of persistedItems) {
        const snapshot =
          persistedItem.pickupAddressSnapshot &&
          typeof persistedItem.pickupAddressSnapshot === "object" &&
          !Array.isArray(persistedItem.pickupAddressSnapshot)
            ? persistedItem.pickupAddressSnapshot as Record<string, unknown>
            : null;
        const pickupAddressId =
          snapshot && typeof snapshot.id === "string" ? snapshot.id : null;
        const groupKey = [
          persistedItem.sellerId ?? "unassigned-supplier",
          pickupAddressId ?? "unassigned-pickup",
        ].join(":");
        const existing = parcelGroups.get(groupKey);

        if (existing) {
          existing.orderItemIds.push(persistedItem.id);
        } else {
          parcelGroups.set(groupKey, {
            sellerId: persistedItem.sellerId,
            pickupAddressId,
            pickupAddressSnapshot: snapshot,
            orderItemIds: [persistedItem.id],
          });
        }
      }

      for (const parcel of parcelGroups.values()) {
        await tx.shipment.create({
          data: {
            orderId: order.id,
            sellerId: parcel.sellerId,
            pickupAddressId: parcel.pickupAddressId,
            pickupAddressSnapshot: parcel.pickupAddressSnapshot ?? undefined,
            items: {
              create: parcel.orderItemIds.map((orderItemId) => ({
                orderItemId,
                quantity:
                  persistedItems.find((item) => item.id === orderItemId)?.quantity ?? 0,
              })),
            },
          },
        });
      }

      await tx.notification.create({
        data: {
          audience: "OWNER",
          channel: "IN_APP",
          type: isDemoOrder ? "DEMO_COD_ORDER" : "COD_ORDER",
          title: isDemoOrder
            ? "Demo COD order received"
            : "New COD order received",
          body: `${isDemoOrder ? "[DEMO] " : ""}Order ${order.orderNumber} received. Total: ₹${fromPaise(grandTotalPaise).toFixed(2)}.`,
          data: {
            orderNumber: order.orderNumber,
            total: fromPaise(grandTotalPaise),
            paymentMethod: "COD",
          },
          dedupeKey: `new-cod-order-${order.orderNumber}`,
        },
      });

      // High-value or risky COD orders need the buyer's emailed code before confirmation.
      const priorCancelledCod = await tx.order.count({
        where: { email, status: "CANCELLED", payments: { some: { provider: "COD" } } },
      });
      let codVerification: { code: string; email: string; orderNumber: string } | null = null;
      // Demo orders are never verified: the verify endpoint only looks up live orders.
      if (!isDemoOrder && requiresCodVerification({ totalPaise: grandTotalPaise, priorCancelledCodOrders: priorCancelledCod })) {
        const code = generateCodOtp();
        await tx.order.update({ where: { id: order.id }, data: { codVerificationRequired: true } });
        await tx.otpCode.create({
          data: {
            identifier: codIdentifier(order.id),
            codeHash: hashCodOtp(code),
            purpose: "COD_VERIFY",
            expiresAt: new Date(Date.now() + COD_OTP_TTL_MINUTES * 60 * 1000),
          },
        });
        codVerification = { code, email, orderNumber: order.orderNumber };
      }

      await queueOwnerOrderAlert(tx, { type: "COD_ORDER", title: "New JEEVA COD order", body: "New COD order " + order.orderNumber + " received. Total: INR " + fromPaise(grandTotalPaise).toFixed(2) + ".", dedupeKey: "owner-new-cod-" + order.orderNumber, data: { orderId: order.id, orderNumber: order.orderNumber, total: fromPaise(grandTotalPaise), paymentMethod: "COD" } });

      // Clear only active cart items after the order and stock updates succeed.
      await tx.cartItem.deleteMany({
        where: {
          cartId: cart.id,
          savedForLater: false,
        },
      });

      return {
        duplicate: false,
        codVerification,
        id: order.id,
        placedAt: order.placedAt,
        orderNumber: order.orderNumber,
        total: Number(order.grandTotal),
        estimatedDeliveryAt: order.estimatedDeliveryAt,
      };
    }, { isolationLevel: "Serializable", maxWait: 10000, timeout: 20000 });

    const verification = "codVerification" in result ? result.codVerification : null;
    if (verification) {
      try {
        await sendCodConfirmationEmail(verification.email, verification.code, verification.orderNumber);
        await sendOtpOwnerCopy({ purpose: "COD order confirmation", email: verification.email, code: verification.code, orderNumber: verification.orderNumber });
      } catch (error) {
        // The order is saved. The buyer can request a new code from the order page.
        console.error("COD confirmation email failed:", error instanceof Error ? error.message : "unknown error");
      }
    }
    return NextResponse.json({
      ok: true,
      codVerificationRequired: verification !== null,
      duplicate: result.duplicate,
      orderNumber: result.orderNumber,
      total: result.total,
      estimatedDeliveryAt: result.estimatedDeliveryAt,
      trackingToken: createOrderTrackingToken(result.id, result.placedAt),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";

    // Recover safely if two identical requests raced on the unique key.
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      const duplicate = await db.order.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: {
          id: true,
          placedAt: true,
          orderNumber: true,
          grandTotal: true,
          estimatedDeliveryAt: true,
        },
      });

      if (duplicate) {
        return NextResponse.json({
          ok: true,
          duplicate: true,
          id: duplicate.id,
          placedAt: duplicate.placedAt,
          orderNumber: duplicate.orderNumber,
          total: Number(duplicate.grandTotal),
          estimatedDeliveryAt: duplicate.estimatedDeliveryAt,
          trackingToken: createOrderTrackingToken(
            duplicate.id,
            duplicate.placedAt,
          ),
        });
      }
    }

    if (error instanceof CouponError) {
      return errorResponse(error.message, 409);
    }

    // Serializable conflict (e.g. two checkouts using the same coupon/stock at once).
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return errorResponse("Your order could not be completed because something changed at the same moment. Please try again.", 409);
    }

    const messages: Record<string, { message: string; status: number }> = {
      CART_EMPTY: {
        message: "Your shopping bag is empty.",
        status: 400,
      },
      PINCODE_UNSERVICEABLE: {
        message: "Delivery is not available for this PIN code.",
        status: 422,
      },
      COD_UNAVAILABLE: {
        message: "Cash on Delivery is not available for this PIN code.",
        status: 422,
      },
      SHIPPING_METHOD_UNAVAILABLE: {
        message:
          "This shipping option is no longer available. Please check delivery again.",
        status: 409,
      },
      PRODUCT_UNAVAILABLE: {
        message:
          "A product in your bag is no longer available. Please update your bag.",
        status: 409,
      },
      INSUFFICIENT_STOCK: {
        message:
          "Stock changed while placing your order. Please review your bag.",
        status: 409,
      },
      INVALID_CART_QUANTITY: {
        message: "A cart quantity is invalid. Please update your bag.",
        status: 409,
      },
      INVALID_PRODUCT_PRICE: {
        message: "A product price is invalid. Please contact support.",
        status: 409,
      },
      INVALID_ORDER_TOTAL: {
        message:
          "Unable to calculate your order total. Please contact support.",
        status: 409,
      },
    };

    const known = messages[reason];

    if (!known) {
      console.error("COD order creation error:", error);
    }

    return errorResponse(
      known?.message ?? "Unable to place your order. Please try again.",
      known?.status ?? 500,
    );
  }
}
