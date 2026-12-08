import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { estimateDelivery } from "@/lib/delivery";

const quoteSchema = z.object({
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit PIN code."),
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
                  include: { category: true },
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

      subtotal += Number(variant.price ?? product.price) * item.quantity;
    }

    const serviceability = await db.pincodeServiceability.findUnique({
      where: { pincode: parsed.data.pincode },
    });

    if (!serviceability || !serviceability.isServiceable) {
      return NextResponse.json(
        {
          error: "Delivery is not currently confirmed for this PIN code. Please contact JEEVA support.",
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

    const options = methods.map((method) => {
      const freeAbove = method.freeAbove === null ? null : Number(method.freeAbove);
      const shipping = freeAbove !== null && subtotal >= freeAbove
        ? 0
        : Number(method.price);

      const minDays = serviceability.etaDays ?? method.minDays;
      const maxDays = serviceability.etaDays ?? method.maxDays;
      const delivery = estimateDelivery(now, minDays, maxDays);

      return {
        id: method.id,
        name: method.name,
        shipping,
        subtotal,
        total: Math.round((subtotal + shipping) * 100) / 100,
        minDays,
        maxDays,
        earliest: delivery.earliest.toISOString(),
        latest: delivery.latest.toISOString(),
      };
    });

    return NextResponse.json({
      serviceable: true,
      pincode: serviceability.pincode,
      city: serviceability.city,
      state: serviceability.state,
      codAvailable: serviceability.codAvailable,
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
