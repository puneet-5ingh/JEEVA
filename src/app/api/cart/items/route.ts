import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { loadPricingContext, priceLines, type PricedLine } from "@/lib/pricing";

const addSchema = z.object({
  variantId: z.string().min(1).max(100),
  quantity: z.number().int().min(1).max(10),
});

const updateSchema = z.object({
  variantId: z.string().min(1).max(100),
  quantity: z.number().int().min(1).max(10).optional(),
  savedForLater: z.boolean().optional(),
}).refine((value) => value.quantity !== undefined || value.savedForLater !== undefined);

const removeSchema = z.object({
  variantId: z.string().min(1).max(100).optional(),
  clear: z.boolean().optional(),
}).refine((value) => Boolean(value.variantId) !== Boolean(value.clear), "Choose one cart removal action.");

async function getGuestCartToken() {
  const store = await cookies();
  return store.get("jeeva_cart")?.value ?? null;
}

const activeProductWhere = {
  status: "ACTIVE" as const,
  deletedAt: null,
  category: { isActive: true },
};

export async function GET() {
  const token = await getGuestCartToken();

  if (!token) {
    return NextResponse.json({ items: [], savedItems: [], subtotal: 0, itemCount: 0, unavailableCount: 0, checkoutReady: false });
  }

  const cart = await db.cart.findUnique({
    where: { guestToken: token },
    include: {
      items: {
        include: {
          variant: {
            include: {
              product: {
                include: {
                  category: { select: { isActive: true } },
                  media: { orderBy: { sortOrder: "asc" }, take: 1 },
                  seller: { select: { id: true, name: true, businessName: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!cart) {
    return NextResponse.json({ items: [], savedItems: [], subtotal: 0, itemCount: 0, unavailableCount: 0, checkoutReady: false });
  }

  // Same engine as checkout: deals and approved seller offers; offer minimums count the active cart only.
  const pricing = await loadPricingContext(cart.items.map((item) => item.variant.product.id));
  const toInput = (item: (typeof cart.items)[number]) => ({
    productId: item.variant.product.id,
    sellerId: item.variant.product.sellerId,
    basePaise: Math.round(Number(item.variant.price ?? item.variant.product.price) * 100),
    quantity: item.quantity,
  });
  const activeRows = cart.items.filter((item) => !item.savedForLater);
  const savedRows = cart.items.filter((item) => item.savedForLater);
  const activePriced = priceLines(activeRows.map(toInput), pricing);
  const savedPriced = priceLines(savedRows.map(toInput), pricing);
  const pricedById = new Map<string, PricedLine>();
  activeRows.forEach((item, index) => pricedById.set(item.id, activePriced.lines[index]!));
  savedRows.forEach((item, index) => pricedById.set(item.id, savedPriced.lines[index]!));

  const items = cart.items.map((item) => {
    const product = item.variant.product;
    const priced = pricedById.get(item.id)!;
    const price = priced.unitPricePaise / 100;
    const productActive =
      item.variant.isActive &&
      product.status === "ACTIVE" &&
      product.deletedAt === null &&
      product.category.isActive;
    const inStock = item.variant.stock >= item.quantity && item.variant.stock > 0;
    const available = productActive && inStock;

    return {
      id: item.id,
      variantId: item.variantId,
      quantity: item.quantity,
      stock: item.variant.stock,
      title: product.title,
      slug: product.slug,
      image: product.media[0]?.url ?? null,
      size: item.variant.size,
      colorName: item.variant.colorName,
      colorHex: item.variant.colorHex,
      price,
      originalPrice: priced.source === "LIST" ? null : priced.basePaise / 100,
      dealName: priced.dealName,
      offerTitle: priced.offerText,
      lineTotal: price * item.quantity,
      savedForLater: item.savedForLater,
      // Who ships it: each seller packs and sends their own parcel; no seller means JEEVA's own stock.
      seller: product.seller ? { id: product.seller.id, name: product.seller.businessName || product.seller.name } : null,
      available,
      availabilityMessage: !productActive
        ? "This product is no longer available."
        : !item.variant.stock
          ? "This variant is out of stock."
          : !inStock
            ? `Only ${item.variant.stock} units are available. Update the quantity to continue.`
            : null,
    };
  });

  const savedItems = items.filter((item) => item.savedForLater);
  const activeItems = items.filter((item) => !item.savedForLater);
  const purchasableItems = activeItems.filter((item) => item.available);
  const subtotal = purchasableItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const itemCount = activeItems.reduce((sum, item) => sum + item.quantity, 0);
  const unavailableCount = activeItems.filter((item) => !item.available).length;

  return NextResponse.json({
    items: activeItems,
    savedItems,
    subtotal,
    itemCount,
    unavailableCount,
    checkoutReady: activeItems.length > 0 && unavailableCount === 0,
    freeShipping: activePriced.freeShippingOffers.length > 0,
  });
}

export async function POST(request: NextRequest) {if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
  const body = await request.json().catch(() => null);
  const parsed = addSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid product or quantity." }, { status: 400 });
  }

  const token = (await getGuestCartToken()) ?? randomUUID();

  try {
    const result = await db.$transaction(async (tx) => {
      const variant = await tx.productVariant.findFirst({
        where: {
          id: parsed.data.variantId,
          isActive: true,
          product: activeProductWhere,
        },
      });

      if (!variant) throw new Error("PRODUCT_UNAVAILABLE");
      if (variant.stock < 1) throw new Error("OUT_OF_STOCK");

      const cart = await tx.cart.upsert({
        where: { guestToken: token },
        create: { guestToken: token },
        update: {},
      });

      const existing = await tx.cartItem.findUnique({
        where: {
          cartId_variantId: {
            cartId: cart.id,
            variantId: variant.id,
          },
        },
      });

      const quantity = (existing?.quantity ?? 0) + parsed.data.quantity;

      if (quantity > variant.stock) throw new Error("INSUFFICIENT_STOCK");

      await tx.cartItem.upsert({
        where: {
          cartId_variantId: {
            cartId: cart.id,
            variantId: variant.id,
          },
        },
        create: {
          cartId: cart.id,
          variantId: variant.id,
          quantity: parsed.data.quantity,
        },
        update: { quantity },
      });

      return { quantity };
    });

    const response = NextResponse.json({ ok: true, ...result });

    if (!(await getGuestCartToken())) {
      response.cookies.set("jeeva_cart", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return response;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";

    const messages: Record<string, string> = {
      PRODUCT_UNAVAILABLE: "This product is no longer available.",
      OUT_OF_STOCK: "This item is out of stock.",
      INSUFFICIENT_STOCK: "The requested quantity exceeds available stock.",
    };

    return NextResponse.json(
      { error: messages[reason] ?? "Unable to add this item." },
      { status: reason in messages ? 409 : 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
  const token = await getGuestCartToken();

  if (!token) {
    return NextResponse.json({ error: "Your cart is empty." }, { status: 404 });
  }

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid quantity." }, { status: 400 });
  }

  try {
    await db.$transaction(async (tx) => {
      const cart = await tx.cart.findUnique({
        where: { guestToken: token },
        select: { id: true },
      });

      if (!cart) throw new Error("CART_NOT_FOUND");

      const item = await tx.cartItem.findUnique({
        where: {
          cartId_variantId: {
            cartId: cart.id,
            variantId: parsed.data.variantId,
          },
        },
        include: { variant: { include: { product: { include: { category: { select: { isActive: true } } } } } } },
      });

      if (!item) throw new Error("ITEM_NOT_FOUND");

      if (
        !item.variant.isActive ||
        item.variant.product.status !== "ACTIVE" ||
        item.variant.product.deletedAt !== null ||
        !item.variant.product.category.isActive
      ) {
        throw new Error("PRODUCT_UNAVAILABLE");
      }

      if (parsed.data.quantity !== undefined && parsed.data.quantity > item.variant.stock) {
        throw new Error("INSUFFICIENT_STOCK");
      }

      await tx.cartItem.update({
        where: { id: item.id },
        data: { ...(parsed.data.quantity !== undefined ? { quantity: parsed.data.quantity } : {}), ...(parsed.data.savedForLater !== undefined ? { savedForLater: parsed.data.savedForLater } : {}) },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = {
      CART_NOT_FOUND: "Your cart was not found.",
      ITEM_NOT_FOUND: "This item is no longer in your cart.",
      PRODUCT_UNAVAILABLE: "This product is no longer available.",
      INSUFFICIENT_STOCK: "The requested quantity exceeds available stock.",
    };

    return NextResponse.json(
      { error: messages[reason] ?? "Unable to update your cart." },
      { status: reason in messages ? 409 : 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
  const token = await getGuestCartToken();

  if (!token) {
    return NextResponse.json({ ok: true });
  }

  const parsed = removeSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart item." }, { status: 400 });
  }

  const cart = await db.cart.findUnique({
    where: { guestToken: token },
    select: { id: true },
  });

  if (cart) {
    await db.cartItem.deleteMany({
      where: {
        cartId: cart.id,
        ...(parsed.data.clear ? {} : { variantId: parsed.data.variantId }),
      },
    });
  }

  return NextResponse.json({ ok: true });
}
