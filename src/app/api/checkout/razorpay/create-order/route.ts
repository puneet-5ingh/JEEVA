import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { isRazorpayEnabled } from "@/lib/payment-flags";
import { estimateDelivery } from "@/lib/delivery";
import { createRazorpayOrder } from "@/lib/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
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
});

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
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

async function findExistingOrder(idempotencyKey: string) {
  return db.order.findUnique({
    where: { idempotencyKey },
    select: {
      id: true,
      orderNumber: true,
      grandTotal: true,
      estimatedDeliveryAt: true,
        placedAt: true,
      payments: {
        where: { provider: "RAZORPAY" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          providerOrderId: true,
          status: true,
          amount: true,
          currency: true,
        },
      },
    },
  });
}

export async function POST(request: NextRequest) {
  const customer = await getCustomerSession();
  const parsed = checkoutSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return errorResponse(
      parsed.error.issues[0]?.message ?? "Invalid checkout details.",
      400,
    );
  }

  const input = parsed.data;
  const email = input.email.toLowerCase();
  const cartToken = (await cookies()).get("jeeva_cart")?.value;

  if (!cartToken) {
    return errorResponse("Your shopping bag is empty.", 400);
  }

  // Online payment is "Coming Soon" until the owner explicitly enables it
  // after verified test-mode and live-mode flows. Keys alone are not enough.
  if (!isRazorpayEnabled()) {
    return errorResponse(
      "Online payment is coming soon. Please use Cash on Delivery.",
      503,
    );
  }

  try {
    const previousOrder = await findExistingOrder(input.idempotencyKey);

    if (previousOrder) {
      const previousPayment = previousOrder.payments[0];

      if (!previousPayment?.providerOrderId) {
        return errorResponse(
          "This checkout is already being processed. Please refresh and try again.",
          409,
        );
      }

      return NextResponse.json({
        ok: true,
        duplicate: true,
        orderNumber: previousOrder.orderNumber,
        total: Number(previousOrder.grandTotal),
        estimatedDeliveryAt: previousOrder.estimatedDeliveryAt,
        razorpay: {
          keyId: process.env.RAZORPAY_KEY_ID,
          orderId: previousPayment.providerOrderId,
          amount: toPaise(previousPayment.amount),
          currency: previousPayment.currency,
        },
        paymentStatus: previousPayment.status,
      });
    }

    const cart = await db.cart.findUnique({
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
      return errorResponse("Your shopping bag is empty.", 400);
    }

    const serviceability = await db.pincodeServiceability.findUnique({
      where: { pincode: input.pincode },
    });

    if (!serviceability || !serviceability.isServiceable) {
      return errorResponse(
        "Delivery is not available for this PIN code.",
        422,
      );
    }

    const shippingMethod = await db.shippingMethod.findFirst({
      where: {
        id: input.shippingMethodId,
        isActive: true,
      },
    });

    if (!shippingMethod) {
      return errorResponse(
        "The selected delivery option is no longer available.",
        422,
      );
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

      if (
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        variant.stock < item.quantity
      ) {
        throw new Error("INSUFFICIENT_STOCK");
      }

      const unitPricePaise = toPaise(
        variant.price ?? product.price,
      );

      if (
        !Number.isSafeInteger(unitPricePaise) ||
        unitPricePaise <= 0
      ) {
        throw new Error("INVALID_PRODUCT_PRICE");
      }

      const lineTotalPaise = unitPricePaise * item.quantity;

      if (!Number.isSafeInteger(lineTotalPaise)) {
        throw new Error("INVALID_ORDER_TOTAL");
      }

      subtotalPaise += lineTotalPaise;

      return {
        productId: product.id,
        variantId: variant.id,
        sellerId: product.sellerId,
        sellerNameSnapshot: product.seller?.name ?? null,
        settlementModeSnapshot: product.seller?.settlementMode ?? null,
        sellerBusinessNameSnapshot: product.seller?.businessName ?? null,
        sellerCostPriceSnapshot: product.sellerCostPrice,
        commissionTypeSnapshot: product.commissionType,
        commissionValueSnapshot: product.commissionValue,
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
      };
    });

    const freeAbove =
      shippingMethod.freeAbove === null
        ? null
        : toPaise(shippingMethod.freeAbove);

    const shippingPaise =
      freeAbove !== null && subtotalPaise >= freeAbove
        ? 0
        : toPaise(shippingMethod.price);

    const grandTotalPaise = subtotalPaise + shippingPaise;

    if (
      !Number.isSafeInteger(grandTotalPaise) ||
      grandTotalPaise <= 0
    ) {
      return errorResponse("Invalid order total.", 400);
    }

    const minDays = serviceability.etaDays ?? shippingMethod.minDays;
    const maxDays = Math.max(minDays, shippingMethod.maxDays);
    const delivery = estimateDelivery(new Date(), minDays, maxDays);

    const orderNumber =
      `JV-${Date.now().toString(36).toUpperCase()}-${randomUUID()
        .slice(0, 6)
        .toUpperCase()}`;

    // Create the gateway order using the server-calculated amount.
    const gatewayOrder = await createRazorpayOrder({
      amountPaise: grandTotalPaise,
      receipt: orderNumber,
      notes: {
        orderNumber,
        checkoutReference: input.idempotencyKey.slice(0, 40),
      },
    });

    const address = {
      fullName: input.fullName,
      email,
      phone: input.phone,
      line1: input.line1,
      line2: input.line2,
      landmark: input.landmark,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      country: "India",
    };

    const order = await db.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { id: true },
      });

      if (existing) {
        throw new Error("CHECKOUT_ALREADY_CREATED");
      }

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
          paymentMethodLabel: "RAZORPAY",
          shippingAddress: address,
          estimatedDeliveryAt: delivery.latest,
          idempotencyKey: input.idempotencyKey,
          items: {
            create: orderItems,
          },
          payments: {
            create: {
              provider: "RAZORPAY",
              method: "online",
              status: "CREATED",
              amount: fromPaise(grandTotalPaise),
              currency: "INR",
              providerOrderId: gatewayOrder.id,
            },
          },
          history: {
            create: {
              status: "PENDING_CONFIRMATION",
              note: "Order created; awaiting verified online payment.",
              source: "system",
            },
          },
        },
        select: {
          id: true,
          orderNumber: true,
          grandTotal: true,
          estimatedDeliveryAt: true,
        placedAt: true,
        },
      });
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
      return createdOrder;
    });

    return NextResponse.json({
      ok: true,
      duplicate: false,
      orderNumber: order.orderNumber,
      total: Number(order.grandTotal),
      estimatedDeliveryAt: order.estimatedDeliveryAt,
      razorpay: {
        keyId: process.env.RAZORPAY_KEY_ID,
        orderId: gatewayOrder.id,
        amount: grandTotalPaise,
        currency: "INR",
      },
      paymentStatus: "CREATED",
    });
  } catch (error) {
    if (error instanceof Error) {
      const knownErrors: Record<string, { message: string; status: number }> = {
        PRODUCT_UNAVAILABLE: {
          message: "A product in your bag is no longer available.",
          status: 409,
        },
        INSUFFICIENT_STOCK: {
          message: "A product in your bag has insufficient stock. Please update your bag.",
          status: 409,
        },
        INVALID_PRODUCT_PRICE: {
          message: "A product has an invalid price. Please contact support.",
          status: 409,
        },
        INVALID_ORDER_TOTAL: {
          message: "Unable to calculate the order total.",
          status: 400,
        },
        RAZORPAY_NOT_CONFIGURED: {
          message: "Online payments are not configured yet.",
          status: 503,
        },
        RAZORPAY_ORDER_CREATION_FAILED: {
          message: "The payment gateway could not create your payment order. Please try again.",
          status: 502,
        },
        INVALID_RAZORPAY_AMOUNT: {
          message: "Invalid payment amount.",
          status: 400,
        },
        INVALID_RAZORPAY_RECEIPT: {
          message: "Invalid payment reference.",
          status: 400,
        },
        INVALID_RAZORPAY_RESPONSE: {
          message: "The payment gateway returned an invalid response.",
          status: 502,
        },
        CHECKOUT_ALREADY_CREATED: {
          message: "This checkout has already been started. Please refresh and try again.",
          status: 409,
        },
      };

      const known = knownErrors[error.message];

      if (known) {
        return errorResponse(known.message, known.status);
      }
    }

    if (isUniqueError(error)) {
      const duplicate = await findExistingOrder(input.idempotencyKey);

      if (duplicate?.payments[0]?.providerOrderId) {
        const payment = duplicate.payments[0];

        return NextResponse.json({
          ok: true,
          duplicate: true,
          orderNumber: duplicate.orderNumber,
          total: Number(duplicate.grandTotal),
          estimatedDeliveryAt: duplicate.estimatedDeliveryAt,
          razorpay: {
            keyId: process.env.RAZORPAY_KEY_ID,
            orderId: payment.providerOrderId,
            amount: toPaise(payment.amount),
            currency: payment.currency,
          },
          paymentStatus: payment.status,
        });
      }
    }

    console.error("Razorpay checkout creation error:", error);

    return errorResponse(
      "Unable to start online payment. Please try again.",
      500,
    );
  }
}

