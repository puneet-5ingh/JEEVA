import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";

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
  variantId: z.string().min(1).max(100),
});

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
    return NextResponse.json({ items: [], savedItems: [], subtotal: 0, itemCount: 0 });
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
                  media: { orderBy: { sortOrder: "asc" }, take: 1 },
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
    return NextResponse.json({ items: [], subtotal: 0, itemCount: 0 });
  }

  const items = cart.items
    .filter((item) =>
      item.variant.isActive &&
      item.variant.product.status === "ACTIVE" &&
      item.variant.product.deletedAt === null
    )
    .map((item) => {
      const product = item.variant.product;
      const price = Number(item.variant.price ?? product.price);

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
        lineTotal: price * item.quantity,
        savedForLater: item.savedForLater,
      };
    });

  const savedItems = items.filter((item) => item.savedForLater);
  const activeItems = items.filter((item) => !item.savedForLater);
  const subtotal = activeItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const itemCount = activeItems.reduce((sum, item) => sum + item.quantity, 0);

  return NextResponse.json({ items: activeItems, savedItems, subtotal, itemCount });
}

export async function POST(request: NextRequest) {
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

export async function PATCH(request: NextRequest) {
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
        include: { variant: { include: { product: true } } },
      });

      if (!item) throw new Error("ITEM_NOT_FOUND");

      if (
        !item.variant.isActive ||
        item.variant.product.status !== "ACTIVE" ||
        item.variant.product.deletedAt !== null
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

export async function DELETE(request: NextRequest) {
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
        variantId: parsed.data.variantId,
      },
    });
  }

  return NextResponse.json({ ok: true });
}
