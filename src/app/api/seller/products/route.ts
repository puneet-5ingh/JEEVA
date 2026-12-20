import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { defaultWarehouseId, restockVariant, ensureStockRow } from "@/lib/inventory/stock-engine";
import { getSellerPortalSettings } from "@/lib/seller-portal-settings";
import { hexColor, productSchema, ownedImageUrl, slugify } from "@/lib/seller-product-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Sellers submit products only. Every product stays PENDING_APPROVAL until an owner approves it.
async function activeSeller(customerId: string) {
  return db.seller.findUnique({ where: { userId: customerId }, select: { id: true, status: true, commissionType: true, commissionValue: true } });
}

// Same shape the product manager already reads, limited to this seller's own products.
// Commission settings are never sent to the seller.
export async function GET() {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const seller = await activeSeller(customer.id);
  if (!seller || seller.status !== "ACTIVE") return NextResponse.json({ error: "This account is not an active seller." }, { status: 403 });

  const [products, categories, brands] = await Promise.all([
    db.product.findMany({
      where: { sellerId: seller.id, deletedAt: null },
      orderBy: { updatedAt: "desc" },
      take: 200,
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
        media: { orderBy: { sortOrder: "asc" } },
        variants: { orderBy: { sku: "asc" } },
      },
    }),
    db.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, parentId: true } }),
    db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const safe = products.map((product) => ({
    ...product,
    commissionType: undefined,
    commissionValue: undefined,
    pickupAddressId: undefined,
    sellerId: product.sellerId,
  }));
  return NextResponse.json({ products: safe, categories, brands, sellerMode: true });
}

export async function POST(request: NextRequest) {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Please sign in to continue." }, { status: 401 });
  const seller = await activeSeller(customer.id);
  if (!seller || seller.status !== "ACTIVE") return NextResponse.json({ error: "This account is not an active seller." }, { status: 403 });

  if (!(await getSellerPortalSettings()).submissionsEnabled) {
    return NextResponse.json({ error: "New product submissions are paused by JEEVA right now." }, { status: 403 });
  }

  const parsed = productSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid product details." }, { status: 400 });
  const data = parsed.data;

  if (!data.media.every((item) => ownedImageUrl(item.url))) {
    return NextResponse.json({ error: "One of the product images is not a valid upload. Please upload the photos again." }, { status: 400 });
  }
  const cost = Number(data.sellerCostPrice);
  const price = Number(data.price);
  if (price < cost) return NextResponse.json({ error: "Selling price cannot be lower than your cost price." }, { status: 400 });
  if (data.compareAtPrice && Number(data.compareAtPrice) < price) {
    return NextResponse.json({ error: "Compare-at price must be greater than or equal to the selling price." }, { status: 400 });
  }
  for (const variant of data.variants) {
    if (variant.compareAtPrice && variant.price && Number(variant.compareAtPrice) < Number(variant.price)) {
      return NextResponse.json({ error: "A variant's compare-at price cannot be lower than its price." }, { status: 400 });
    }
    if (variant.colorHex && !hexColor.safeParse(variant.colorHex).success) {
      return NextResponse.json({ error: "Colour hex must look like #A1B2C3." }, { status: 400 });
    }
  }

  const [category, brand, pickup] = await Promise.all([
    db.category.findFirst({ where: { id: data.categoryId, isActive: true }, select: { id: true } }),
    data.brandId ? db.brand.findUnique({ where: { id: data.brandId }, select: { id: true } }) : Promise.resolve(null),
    db.pickupAddress.findFirst({ where: { sellerId: seller.id, isActive: true }, select: { id: true } }),
  ]);
  if (!category) return NextResponse.json({ error: "Select a valid category." }, { status: 400 });
  if (data.brandId && !brand) return NextResponse.json({ error: "Select a valid brand." }, { status: 400 });
  if (!pickup) return NextResponse.json({ error: "No active pickup address is set for your account. Ask the JEEVA team to add one." }, { status: 400 });

  const slug = `${slugify(data.title)}-${randomBytes(3).toString("hex")}`;
  const skuPrefix = seller.id.slice(-4).toUpperCase();
  const specs = Object.fromEntries(Object.entries(data.specs ?? {}).filter(([key, value]) => key.trim() && value.trim()).slice(0, 30));
  const tags = (data.tags ?? []).slice(0, 30);

  try {
    const product = await db.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          title: data.title,
          slug,
          description: data.description,
          specs,
          categoryId: data.categoryId,
          brandId: data.brandId || null,
          gender: data.gender,
          tags,
          price: data.price,
          compareAtPrice: data.compareAtPrice || null,
          weightGrams: data.weightGrams,
          sellerId: seller.id,
          pickupAddressId: pickup.id,
          sellerCostPrice: data.sellerCostPrice,
          commissionType: seller.commissionType,
          commissionValue: seller.commissionValue,
          status: "PENDING_APPROVAL",
          reviewNote: null,
          metaTitle: data.metaTitle || null,
          metaDescription: data.metaDescription || null,
          media: {
            create: data.media.map((item, index) => ({ type: "IMAGE", url: item.url, alt: data.title, angle: "FRONT", sortOrder: index })),
          },
        },
      });

      for (const [index, variant] of data.variants.entries()) {
        const sku = variant.sku?.trim() || `${skuPrefix}-${randomBytes(3).toString("hex").toUpperCase()}-${index + 1}`;
        const createdVariant = await tx.productVariant.create({
          data: {
            productId: created.id,
            sku,
            size: variant.size || null,
            colorName: variant.colorName || null,
            colorHex: variant.colorHex || null,
            price: variant.price || null,
            compareAtPrice: variant.compareAtPrice || null,
            stock: 0,
            lowStockThreshold: variant.lowStockThreshold ?? 5,
            isActive: true,
          },
        });
        const warehouseId = await defaultWarehouseId(tx);
        await ensureStockRow(tx, createdVariant.id, warehouseId);
        if (variant.stock > 0) {
          await restockVariant(tx, {
            variantId: createdVariant.id,
            warehouseId,
            quantity: variant.stock,
            type: "OPENING_BALANCE",
            reason: "Opening stock from seller product submission",
            idempotencyKey: `variant-create:${createdVariant.id}`,
          });
        }
      }
      return created;
    });

    return NextResponse.json({ id: product.id, status: product.status, message: "Product submitted. It will go live after JEEVA approves it." }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Product could not be saved. Please check the details and try again." }, { status: 500 });
  }
}

// Editing after submission is not open to sellers yet, so changes go through JEEVA.
export async function PATCH() {
  return NextResponse.json({ error: "Submitted products cannot be edited yet. Contact the JEEVA team for changes." }, { status: 409 });
}
