import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { resolveCoupon } from "@/lib/coupon-service";
import { z } from "zod";
import { db } from "@/lib/db";
import { estimateDelivery } from "@/lib/delivery";
import { resolveActiveGateway } from "@/lib/payments/gateway-service";
import { checkCheckoutServiceability, isLiveServiceabilityEnabled } from "@/lib/checkout-serviceability";
import { codeMessage, findSellerCode, normalizeCode, priceCart } from "@/lib/pricing";

const quoteSchema = z.object({
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit PIN code."),
  couponCode: z.string().trim().max(40).optional(),
});

export async function POST(request: NextRequest) {
  const parsed = quoteSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid PIN code." },
      { status: 400 },
    );
  }

  const token = (await cookies()).get("jeeva_cart")?.value;

  if (!token) {
    return NextResponse.json({ error: "Your shopping bag is empty." }, { status: 400 });
  }

  try {
    const cart = await db.cart.findUnique({
      where: { guestToken: token },
      include: {
        items: {
          where: { savedForLater: false },
          include: {
            variant: {
              include: {
                product: {
                  include: { category: true, pickupAddress: true },
                },
              },
            },
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      return NextResponse.json({ error: "Your shopping bag is empty." }, { status: 400 });
    }

    let subtotal = 0;

    for (const item of cart.items) {
      const { variant } = item;
      const product = variant.product;

      if (
        !variant.isActive ||
        !product ||
        product.status !== "ACTIVE" ||
        product.deletedAt !== null ||
        !product.category.isActive
      ) {
        return NextResponse.json(
          { error: "A product in your bag is no longer available. Please update your bag." },
          { status: 409 },
        );
      }

      if (variant.stock < item.quantity) {
        return NextResponse.json(
          { error: `${product.title} does not have enough stock. Please update your bag.` },
          { status: 409 },
        );
      }

    }

    // A code is either a seller offer code (Promotion) or a JEEVA store coupon (Coupon).
    const sellerCode = parsed.data.couponCode ? await findSellerCode(parsed.data.couponCode) : null;
    // Same engine as place-order: deals and approved seller offers (lowest price wins).
    const priced = await priceCart(cart.items.map((item) => ({
      productId: item.variant.product.id,
      sellerId: item.variant.product.sellerId,
      basePaise: Math.round(Number(item.variant.price ?? item.variant.product.price) * 100),
      quantity: item.quantity,
    })), { code: sellerCode?.running ? sellerCode.code : null });
    const sellerCoupon = sellerCode
      ? !sellerCode.running
        ? { code: sellerCode.code, ok: false, message: `${sellerCode.code} is not active right now.`, kind: "SELLER" as const }
        : (() => {
          const result = priced.code ?? { status: "NOT_IN_BAG" as const, title: sellerCode.title, minOrderPaise: 0 };
          return { code: sellerCode.code, ok: result.status === "APPLIED", message: codeMessage(sellerCode.code, result), kind: "SELLER" as const };
        })()
      : null;
    subtotal = priced.subtotalPaise / 100;
    const sellerFreeShipping = priced.freeShippingOffers.length > 0;

    if (isLiveServiceabilityEnabled()) {
      // Group the bag by pickup origin; check every origin → destination route.
      const defaultPickup = await db.pickupAddress.findFirst({
        where: { isActive: true, isDefault: true },
        select: { pincode: true },
      });
      const groups = new Map<string, { weightKg: number; declaredValue: number }>();
      for (const item of cart.items) {
        const product = item.variant.product;
        const pickupPincode = product.pickupAddress?.isActive
          ? product.pickupAddress.pincode
          : defaultPickup?.pincode;
        if (!pickupPincode) {
          return NextResponse.json(
            { error: "One item in your bag cannot be shipped right now. Remove it from your bag, or contact JEEVA support for help.", serviceable: false },
            { status: 422 },
          );
        }
        const group = groups.get(pickupPincode) ?? { weightKg: 0, declaredValue: 0 };
        group.weightKg += ((product.weightGrams || 400) * item.quantity) / 1000;
        group.declaredValue += (priced.lines[cart.items.indexOf(item)]?.lineTotalPaise ?? 0) / 100;
        groups.set(pickupPincode, group);
      }
      try {
        await checkCheckoutServiceability({
          deliveryPostcode: parsed.data.pincode,
          parcels: [...groups.entries()].map(([pickupPincode, group]) => ({ pickupPincode, ...group })),
        });
      } catch (error) {
        // Fail closed: never assume a PIN is serviceable when the courier check fails.
        console.error("Live serviceability check failed:", error);
        return NextResponse.json(
          { error: "We could not check delivery to this PIN code just now. Please wait a minute and try again. Your bag is safe.", serviceable: false },
          { status: 503 },
        );
      }
    }

    const serviceability = await db.pincodeServiceability.findUnique({
      where: { pincode: parsed.data.pincode },
    });

    if (!serviceability) {
      // Record the unknown PIN automatically so the owner sees the demand in
      // Delivery & policies. It is added OFF: nothing is delivered until the owner turns it on.
      await db.pincodeServiceability.upsert({
        where: { pincode: parsed.data.pincode },
        create: { pincode: parsed.data.pincode, isServiceable: false, codAvailable: false, source: "CUSTOMER_ENTRY" },
        update: {},
      }).catch((error) => console.error("Could not record PIN demand:", error));
    }

    if (!serviceability || !serviceability.isServiceable) {
      return NextResponse.json(
        {
          error: `We do not deliver to PIN ${parsed.data.pincode} yet. Check the PIN code, or try a nearby one. If you think this is a mistake, contact JEEVA support.`,
          serviceable: false,
        },
        { status: 422 },
      );
    }

    const methods = await db.shippingMethod.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });

    if (methods.length === 0) {
      return NextResponse.json(
        { error: "Shipping options are temporarily unavailable." },
        { status: 503 },
      );
    }

    const now = new Date();
    const customer = await getCustomerSession();
    const subtotalPaise = Math.round(subtotal * 100);

    const options = await Promise.all(methods.map(async (method) => {
      const freeAbove = method.freeAbove === null ? null : Number(method.freeAbove);
      // A seller free-shipping offer covering the whole bag waives delivery (the seller funds it).
      const shipping = sellerFreeShipping || (freeAbove !== null && subtotal >= freeAbove)
        ? 0
        : Number(method.price);

      const minDays = serviceability.etaDays ?? method.minDays;
      const maxDays = serviceability.etaDays ?? method.maxDays;
      const delivery = estimateDelivery(now, minDays, maxDays);

      // Coupon preview: the same server-side rules place-order enforces.
      let discount = 0;
      let shippingAfter = shipping;
      let coupon: { code: string; ok: boolean; message: string; kind: "SELLER" | "STORE" } | null = sellerCoupon;
      if (parsed.data.couponCode && !sellerCode) {
        const result = await resolveCoupon(db, {
          code: parsed.data.couponCode,
          subtotalPaise,
          shippingPaise: Math.round(shipping * 100),
          userId: customer?.id ?? null,
          // Only the signed-in customer's own history; guests are checked at order time.
          email: customer?.email ?? null,
        });
        coupon = { code: result.code || normalizeCode(parsed.data.couponCode), ok: result.ok, message: result.ok ? result.label : result.reason, kind: "STORE" };
        if (result.ok) {
          discount = result.discountPaise / 100;
          shippingAfter = Math.max(0, shipping - result.shippingDiscountPaise / 100);
        }
      }

      return {
        id: method.id,
        name: method.name,
        shipping: shippingAfter,
        discount,
        coupon,
        sellerFreeShipping,
        savings: priced.savingsPaise / 100,
        subtotal,
        total: Math.round((subtotal - discount + shippingAfter) * 100) / 100,
        minDays,
        maxDays,
        earliest: delivery.earliest.toISOString(),
        latest: delivery.latest.toISOString(),
      };
    }));

    const onlineGateway = await resolveActiveGateway();

    return NextResponse.json({
      serviceable: true,
      pincode: serviceability.pincode,
      city: serviceability.city,
      state: serviceability.state,
      codAvailable: serviceability.codAvailable,
      // Resolved server-side from the SUPER_ADMIN selection. Display only:
      // the create-order route resolves the gateway again and ignores the client.
      onlinePaymentEnabled: onlineGateway.ok,
      onlineGateway: onlineGateway.ok ? onlineGateway.id : null,
      // One parcel per seller (JEEVA's own stock counts as one): shown so the shopper expects separate deliveries.
      parcels: new Set(cart.items.map((item) => item.variant.product.sellerId ?? "jeeva")).size,
      options,
    });
  } catch (error) {
    console.error("Checkout quote error:", error);

    return NextResponse.json(
      { error: "Unable to calculate delivery. Please try again." },
      { status: 500 },
    );
  }
}
