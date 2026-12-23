import { devLocalUploadEnabled, isDevLocalImagePath } from "@/lib/dev-local-upload";
import { isLocalMediaPath } from "@/lib/media-paths";
import { parseRichContent, safeImageUrl, safeVideoUrl } from "@/lib/rich-content";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { randomUUID } from "node:crypto";
import { defaultWarehouseId, restockVariant, adjustOnHand, ensureStockRow } from "@/lib/inventory/stock-engine";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type Body = Record<string, unknown>;

type VariantInput = {
  id?: string;
  sku: string;
  size: string | null;
  colorName: string | null;
  colorHex: string | null;
  price: number | null;
  compareAtPrice: number | null;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
};

function isRecord(value: unknown): value is Body {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validOrigin(request: NextRequest): boolean {
  const appUrl = process.env.APP_URL;

  if (!appUrl) return false;

  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    return new URL(origin).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

function text(value: unknown, maxLength = 5000): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function optionalText(value: unknown, maxLength = 5000): string | null {
  const result = text(value, maxLength);
  return result || null;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function validMoney(value: unknown, required = false): number | null {
  if (value === null || value === undefined || value === "") {
    return required ? null : null;
  }

  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0 || amount > 100000000) {
    return null;
  }

  return amount;
}

function validInteger(value: unknown, fallback: number): number | null {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  const number = Number(value);

  if (!Number.isInteger(number) || number < 0 || number > 100000000) {
    return null;
  }

  return number;
}

function parseVariants(value: unknown):
  | { ok: true; variants: VariantInput[] }
  | { ok: false; error: string } {
  if (!Array.isArray(value) || value.length > 100) {
    return { ok: false, error: "Invalid variants. Maximum 100 variants are allowed." };
  }

  const variants: VariantInput[] = [];
  const seenSkus = new Set<string>();

  for (const item of value) {
    if (!isRecord(item)) {
      return { ok: false, error: "Invalid variant data." };
    }

    const sku = text(item.sku, 100);

    if (!sku) {
      return { ok: false, error: "Every variant must have a SKU." };
    }

    const normalizedSku = sku.toLowerCase();

    if (seenSkus.has(normalizedSku)) {
      return { ok: false, error: `Duplicate SKU in form: ${sku}` };
    }

    seenSkus.add(normalizedSku);

    const stock = validInteger(item.stock, 0);
    const lowStockThreshold = validInteger(item.lowStockThreshold, 5);
    const price = item.price === null || item.price === undefined || item.price === ""
      ? null
      : validMoney(item.price);
    const compareAtPrice = item.compareAtPrice === null ||
      item.compareAtPrice === undefined ||
      item.compareAtPrice === ""
      ? null
      : validMoney(item.compareAtPrice);

    if (stock === null || lowStockThreshold === null) {
      return { ok: false, error: `Invalid stock quantity for SKU ${sku}.` };
    }

    if (price === null && item.price !== null && item.price !== undefined && item.price !== "") {
      return { ok: false, error: `Invalid variant price for SKU ${sku}.` };
    }

    if (
      compareAtPrice === null &&
      item.compareAtPrice !== null &&
      item.compareAtPrice !== undefined &&
      item.compareAtPrice !== ""
    ) {
      return { ok: false, error: `Invalid compare-at price for SKU ${sku}.` };
    }

    const colorHex = optionalText(item.colorHex, 20);

    if (colorHex && !/^#[0-9a-fA-F]{6}$/.test(colorHex)) {
      return { ok: false, error: `Invalid colour hex code for SKU ${sku}.` };
    }

    variants.push({
      id: optionalText(item.id, 100) ?? undefined,
      sku,
      size: optionalText(item.size, 50),
      colorName: optionalText(item.colorName, 100),
      colorHex,
      price,
      compareAtPrice,
      stock,
      lowStockThreshold,
      isActive: item.isActive !== false,
    });
  }

  return { ok: true, variants };
}

type MediaInput = { type: "IMAGE" | "VIDEO"; url: string; alt: string; sortOrder: number };

function parseMedia(value: unknown, legacyImages: unknown, title: string):
  | { ok: true; media: MediaInput[] }
  | { ok: false; error: string } {
  const raw = Array.isArray(value) ? value : Array.isArray(legacyImages) ? legacyImages.map((url) => ({ type: "IMAGE", url })) : [];
  if (raw.length > 25) return { ok: false, error: "A product can have at most 25 media files." };
  const media: MediaInput[] = [];
  const seen = new Set<string>();
  for (const [index, item] of raw.entries()) {
    if (!isRecord(item)) return { ok: false, error: "Invalid product media entry." };
    const url = text(item.url, 2000);
    if (!url) continue;
    // Local development photos (no Cloudinary) are stored as /uploads/seller-products/... paths.
    if (devLocalUploadEnabled() && isDevLocalImagePath(url)) {
      const devType = text(item.type, 10) || "IMAGE";
      if (!seen.has(devType + ":" + url)) { seen.add(devType + ":" + url); const requested = Number(item.sortOrder); media.push({ type: "IMAGE", url, alt: text(item.alt, 300) || title, sortOrder: Number.isInteger(requested) && requested >= 0 ? requested : index }); }
      continue;
    }
    // Photos and videos uploaded to our own server are stored as /media/... paths.
    if (!isLocalMediaPath(url)) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { ok: false, error: "Product media URLs must use HTTP or HTTPS." };
      } catch { return { ok: false, error: "Every product media item must have a valid URL." }; }
    }
    const type = text(item.type, 10) || "IMAGE";
    if (type !== "IMAGE" && type !== "VIDEO") return { ok: false, error: "Media type must be IMAGE or VIDEO." };
    if (seen.has(type + ":" + url)) continue;
    seen.add(type + ":" + url);
    const requestedOrder = Number(item.sortOrder);
    media.push({ type, url, alt: text(item.alt, 300) || title, sortOrder: Number.isInteger(requestedOrder) && requestedOrder >= 0 ? requestedOrder : index });
  }
  if (media.filter((item) => item.type === "IMAGE").length > 20) return { ok: false, error: "A product can have at most 20 images." };
  if (media.filter((item) => item.type === "VIDEO").length > 5) return { ok: false, error: "A product can have at most 5 videos." };
  return { ok: true, media };
}

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const owner = await getOwnerSession();

    if (!owner) {
      return errorResponse("Unauthorized.", 401);
    }

    if (!validOrigin(request)) {
      return errorResponse("Invalid request origin.", 403);
    }

    const { id } = await context.params;

    if (!id) {
      return errorResponse("Product ID is required.");
    }

    const rawBody: unknown = await request.json();

    if (!isRecord(rawBody)) {
      return errorResponse("Invalid request body.");
    }

    const body = rawBody;

    const title = text(body.title, 200);
    const description = text(body.description, 10000);
    const categoryId = text(body.categoryId, 100);
    const brandId = optionalText(body.brandId, 100);

    if (!title) return errorResponse("Product title is required.");
    if (!description) return errorResponse("Product description is required.");
    if (!categoryId) return errorResponse("Please select a category.");

    const price = validMoney(body.price, true);

    if (price === null || price <= 0) {
      return errorResponse("Enter a valid selling price.");
    }

    const compareAtPrice = body.compareAtPrice === null ||
      body.compareAtPrice === undefined ||
      body.compareAtPrice === ""
      ? null
      : validMoney(body.compareAtPrice);

    if (
      compareAtPrice === null &&
      body.compareAtPrice !== null &&
      body.compareAtPrice !== undefined &&
      body.compareAtPrice !== ""
    ) {
      return errorResponse("Enter a valid compare-at price.");
    }

    const taxRate = validMoney(body.taxRate ?? 0);

    if (taxRate === null || taxRate > 100) {
      return errorResponse("Enter a valid tax rate.");
    }

    const weightGrams = validInteger(body.weightGrams, 0);

    if (weightGrams === null) {
      return errorResponse("Enter a valid product weight.");
    }

    const requestedSlug = slugify(text(body.slug, 220) || title);

    if (!requestedSlug) {
      return errorResponse("A valid product URL slug is required.");
    }

    const statusValue = text(body.status, 30) || "DRAFT";

    if (!["DRAFT", "ACTIVE", "ARCHIVED"].includes(statusValue)) {
      return errorResponse("Invalid product status.");
    }

    const genderValue = text(body.gender, 30) || "UNISEX";

    if (!["MEN", "WOMEN", "UNISEX"].includes(genderValue)) {
      return errorResponse("Invalid gender selection.");
    }

    const sellerId = text(body.sellerId, 100);
    const pickupAddressId = text(body.pickupAddressId, 100);
    const sellerCostPrice = validMoney(body.sellerCostPrice, true);
    const commissionType = text(body.commissionType, 20) || "PERCENTAGE";
    const commissionValue = body.commissionValue == null || body.commissionValue === ""
      ? null
      : validMoney(body.commissionValue, true);

    if (!sellerId || !pickupAddressId) {
      return errorResponse("Select a supplier and its pickup address.");
    }
    if (sellerCostPrice === null || sellerCostPrice <= 0) {
      return errorResponse("Supplier cost price must be greater than zero.");
    }
    if (!["PERCENTAGE", "FIXED"].includes(commissionType)) {
      return errorResponse("Invalid commission type.");
    }
    if (body.commissionValue != null && body.commissionValue !== "" &&
        (commissionValue === null || commissionValue < 0 ||
         (commissionType === "PERCENTAGE" && commissionValue > 100))) {
      return errorResponse("Enter a valid commission value.");
    }

    const rawSpecs = isRecord(body.specs) ? body.specs : {};
    const specs = Object.fromEntries(Object.entries(rawSpecs).filter(([key, value]) => typeof value === "string" && key.trim() && key.length <= 80 && value.trim()).slice(0, 30).map(([key, value]) => [key.trim(), String(value).trim().slice(0, 500)]));
    const mediaResult = parseMedia(body.media, body.images, title);
    // Premium content: left unchanged when an older form does not send it.
    const rich = body.richContent === undefined ? null : parseRichContent(body.richContent, safeImageUrl, safeVideoUrl);
    if (rich && !rich.ok) return errorResponse(rich.error);

    if (!mediaResult.ok) {
      return errorResponse(mediaResult.error);
    }

    const variantsResult = parseVariants(body.variants);

    if (!variantsResult.ok) {
      return errorResponse(variantsResult.error);
    }

    const variants = variantsResult.variants;

    const existingProduct = await db.product.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: {
        variants: true,
      },
    });

    if (!existingProduct) {
      return errorResponse("Product not found.", 404);
    }

    const [seller, pickupAddress] = await Promise.all([
      db.seller.findUnique({
        where: { id: sellerId },
        select: { id: true, status: true },
      }),
      db.pickupAddress.findUnique({
        where: { id: pickupAddressId },
        select: { id: true, sellerId: true, isActive: true },
      }),
    ]);

    if (!seller || seller.status !== "ACTIVE") {
      return errorResponse("Selected supplier is inactive or unavailable.");
    }
    if (!pickupAddress || !pickupAddress.isActive || pickupAddress.sellerId !== seller.id) {
      return errorResponse("Select an active pickup address belonging to the selected supplier.");
    }

    const category = await db.category.findFirst({
      where: {
        id: categoryId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!category) {
      return errorResponse("Selected category is unavailable.");
    }

    if (brandId) {
      const brand = await db.brand.findUnique({
        where: { id: brandId },
        select: { id: true },
      });

      if (!brand) {
        return errorResponse("Selected brand was not found.");
      }
    }

    const duplicateSlug = await db.product.findFirst({
      where: {
        slug: requestedSlug,
        id: { not: id },
        deletedAt: null,
      },
      select: { id: true },
    });

    if (duplicateSlug) {
      return errorResponse("This product URL slug is already in use.");
    }

    const existingVariantIds = new Set(
      existingProduct.variants.map((variant) => variant.id),
    );

    for (const variant of variants) {
      if (variant.id && !existingVariantIds.has(variant.id)) {
        return errorResponse("A submitted variant does not belong to this product.");
      }

      const skuOwner = await db.productVariant.findUnique({
        where: { sku: variant.sku },
        select: { id: true, productId: true },
      });

      if (skuOwner && skuOwner.productId !== id) {
        return errorResponse(`SKU ${variant.sku} is already used by another product.`);
      }
    }

    const updated = await db.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          title,
          slug: requestedSlug,
          description,
          specs,
          ...(rich && rich.ok ? { richContent: rich.blocks } : {}),
          categoryId,
          brandId,
          sellerId,
          pickupAddressId,
          sellerCostPrice,
          commissionType: commissionType as "PERCENTAGE" | "FIXED",
          commissionValue,
          price,
          compareAtPrice,
          taxRate,
          weightGrams,
          status: statusValue as "DRAFT" | "ACTIVE" | "ARCHIVED",
          gender: genderValue as "MEN" | "WOMEN" | "UNISEX",
          hsnCode: optionalText(body.hsnCode, 30),
          tags: Array.isArray(body.tags)
            ? body.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean).slice(0, 50)
            : [],
          isFeatured: body.isFeatured === true,
          isTrending: body.isTrending === true,
          isNewArrival: body.isNewArrival === true,
          isBestSeller: body.isBestSeller === true,
          badge: optionalText(body.badge, 60),
          metaTitle: optionalText(body.metaTitle, 200),
          metaDescription: optionalText(body.metaDescription, 500),
        },
      });

      // Replace product media records only; product, order and inventory records remain untouched.
      await tx.productMedia.deleteMany({
        where: { productId: id },
      });

      if (mediaResult.media.length > 0) {
        await tx.productMedia.createMany({
          data: mediaResult.media.map((item) => ({
            productId: id,
            type: item.type,
            url: item.url,
            alt: item.alt,
            sortOrder: item.sortOrder,
          })),
        });
      }

      const submittedIds = new Set(
        variants.filter((variant) => variant.id).map((variant) => variant.id as string),
      );

      // Deactivate omitted variants instead of deleting them.
      const omittedActiveVariants = existingProduct.variants.filter(
        (variant) => variant.isActive && !submittedIds.has(variant.id),
      );

      for (const variant of omittedActiveVariants) {
        await tx.productVariant.update({
          where: { id: variant.id },
          data: { isActive: false },
        });
      }

      for (const variant of variants) {
        if (variant.id) {
          const oldVariant = existingProduct.variants.find(
            (item) => item.id === variant.id,
          );

          if (!oldVariant) {
            throw new Error("Variant not found for this product.");
          }

          await tx.productVariant.update({
            where: { id: variant.id },
            data: {
              sku: variant.sku,
              size: variant.size,
              colorName: variant.colorName,
              colorHex: variant.colorHex,
              price: variant.price,
              compareAtPrice: variant.compareAtPrice,
              lowStockThreshold: variant.lowStockThreshold,
              isActive: variant.isActive,
            },
          });

          const stockDelta = variant.stock - oldVariant.stock;
          const editorWarehouseId = await defaultWarehouseId(tx);
          await ensureStockRow(tx, variant.id, editorWarehouseId);
          if (stockDelta !== 0) {
            await adjustOnHand(tx, {
              variantId: variant.id,
              warehouseId: editorWarehouseId,
              delta: stockDelta,
              type: stockDelta > 0 ? "MANUAL_INCREASE" : "MANUAL_DECREASE",
              reason: "Stock set in product editor",
              idempotencyKey: `product-editor:${variant.id}:${randomUUID()}`,
              actorId: owner.id,
            });
          }
        } else {
          const createdVariant = await tx.productVariant.create({
            data: {
              productId: id,
              sku: variant.sku,
              size: variant.size,
              colorName: variant.colorName,
              colorHex: variant.colorHex,
              price: variant.price,
              compareAtPrice: variant.compareAtPrice,
              stock: 0,
              lowStockThreshold: variant.lowStockThreshold,
              isActive: variant.isActive,
            },
          });

          const createWarehouseId = await defaultWarehouseId(tx);
          await ensureStockRow(tx, createdVariant.id, createWarehouseId);
          if (variant.stock > 0) {
            await restockVariant(tx, {
              variantId: createdVariant.id,
              warehouseId: createWarehouseId,
              quantity: variant.stock,
              type: "MANUAL_INCREASE",
              reason: "Initial stock when variant was created",
              idempotencyKey: `variant-create:${createdVariant.id}`,
              actorId: owner.id,
            });
          }
        }
      }

      return tx.product.findUnique({
        where: { id },
        include: {
          category: true,
          brand: true,
          media: { orderBy: { sortOrder: "asc" } },
          variants: { orderBy: { sku: "asc" } },
        },
      });
    });

    return NextResponse.json({ product: updated });
  } catch (error) {
    console.error("Admin product update failed:", error);

    if (
      isRecord(error) &&
      error.code === "P2002"
    ) {
      return errorResponse("A product slug or variant SKU is already in use.", 409);
    }

    return errorResponse(
      error instanceof Error ? error.message : "Unable to update product.",
      500,
    );
  }
}

export async function GET(
  _request: NextRequest,
  context: RouteContext,
) {
  try {
    const owner = await getOwnerSession();

    if (!owner) {
      return errorResponse("Unauthorized.", 401);
    }

    const { id } = await context.params;

    const product = await db.product.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: {
        category: true,
        brand: true,
        media: { orderBy: { sortOrder: "asc" } },
        variants: { orderBy: { sku: "asc" } },
        seller: {
          select: { id: true, name: true, businessName: true },
        },
        pickupAddress: {
          select: { id: true, label: true, city: true, state: true, pincode: true },
        },
      },
    });

    if (!product) {
      return errorResponse("Product not found.", 404);
    }

    return NextResponse.json({ product });
  } catch (error) {
    console.error("Admin product fetch failed:", error);
    return errorResponse("Unable to load product.", 500);
  }
}


