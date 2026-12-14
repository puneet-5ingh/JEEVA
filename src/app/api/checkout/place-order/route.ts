import { randomUUID } from "crypto";
import { queueOwnerOrderAlert } from "@/lib/order-notifications";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { claimCouponUse, resolveCoupon } from "@/lib/coupon-service";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { estimateDelivery } from "@/lib/delivery";
import { createOrderTrackingToken } from "@/lib/order-tracking";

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
                    include: { category: true, seller: true, pickupAddress: true },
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

      const orderItems = cart.items.map((item) => {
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

        const unitPricePaise = toPaise(variant.price ?? product.price);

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
          commissionType: product.commissionType,
          commissionValue: product.commissionValue,
          pickupAddress: product.pickupAddress ? { id: product.pickupAddress.id, label: product.pickupAddress.label, contactName: product.pickupAddress.contactName, phone: product.pickupAddress.phone, line1: product.pickupAddress.line1, line2: product.pickupAddress.line2, landmark: product.pickupAddress.landmark, city: product.pickupAddress.city, state: product.pickupAddress.state, pincode: product.pickupAddress.pincode, country: product.pickupAddress.country, gstin: product.pickupAddress.gstin } : null,
          title: product.title,
          size: variant.size,
          colorName: variant.colorName,
          quantity: item.quantity,
          unitPricePaise,
          lineTotalPaise,
        };
      });

      const freeAbovePaise =
        shippingMethod.freeAbove === null
          ? null
          : toPaise(shippingMethod.freeAbove);

      const baseShippingPaise =
        freeAbovePaise !== null && subtotalPaise >= freeAbovePaise
          ? 0
          : toPaise(shippingMethod.price);

      // Coupon is re-validated inside the transaction with database prices.
      let discountPaise = 0;
      let shippingPaise = baseShippingPaise;
      let couponId: string | null = null;
      if (input.couponCode) {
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

      // Atomic stock deduction: competing checkouts cannot sell the same units.
      for (const item of orderItems) {
        const stockUpdate = await tx.productVariant.updateMany({
          where: {
            id: item.variantId,
            isActive: true,
            stock: { gte: item.quantity },
            product: {
              status: "ACTIVE",
              deletedAt: null,
              category: { isActive: true },
            },
          },
          data: {
            stock: { decrement: item.quantity },
          },
        });

        if (stockUpdate.count !== 1) {
          throw new Error("INSUFFICIENT_STOCK");
        }
      }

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
            create: orderItems.map((item) => ({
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

      // Record every stock deduction in the permanent inventory ledger.
      await tx.inventoryMovement.createMany({
        data: orderItems.map((item) => ({
          variantId: item.variantId,
          delta: -item.quantity,
          reason: "ORDER_PLACED",
          orderId: order.id,
        })),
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
        id: order.id,
        placedAt: order.placedAt,
        orderNumber: order.orderNumber,
        total: Number(order.grandTotal),
        estimatedDeliveryAt: order.estimatedDeliveryAt,
      };
    }, { isolationLevel: "Serializable", maxWait: 10000, timeout: 20000 });

    return NextResponse.json({
      ok: true,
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
