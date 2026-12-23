import { parseRichContent, safeImageUrl, safeVideoUrl } from "@/lib/rich-content";
import { isLocalMediaPath } from "@/lib/media-paths";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { defaultWarehouseId, restockVariant, ensureStockRow } from "@/lib/inventory/stock-engine";

function validOrigin(request: NextRequest) {
  const appUrl = process.env.APP_URL;
  const origin = request.headers.get("origin");

  if (!appUrl || !origin) return false;

  try {
    return new URL(origin).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, max = 5000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
}

function validMoney(value: unknown, allowZero = false) {
  if (value === null || value === undefined || value === "") return false;

  const number = Number(value);

  return Number.isFinite(number) &&
    (allowZero ? number >= 0 : number > 0);
}

function parseProduct(body: Record<string, unknown>) {
  const title = text(body.title, 180);
  const description = text(body.description, 10000);
  const categoryId = text(body.categoryId, 100);
  const brandId = text(body.brandId, 100) || null;
  const slug = slugify(text(body.slug, 160) || title);
  const price = String(body.price ?? "");
  const compareAtPrice = text(body.compareAtPrice, 30);
  const taxRate = Number(body.taxRate ?? 0);
  const weightGrams = Number(body.weightGrams ?? 400);
  const gender = text(body.gender, 20);
  const status = text(body.status, 20);
  const sellerId = text(body.sellerId, 100);
  const pickupAddressId = text(body.pickupAddressId, 100);
  const sellerCostPrice = Number(body.sellerCostPrice);
  const commissionType = text(body.commissionType, 20) || "PERCENTAGE";
  const commissionValue = body.commissionValue == null || body.commissionValue === ""
    ? null
    : Number(body.commissionValue);

  if (!sellerId || !pickupAddressId) {
    throw new Error("Select a supplier and its pickup address.");
  }
  if (!Number.isFinite(sellerCostPrice) || sellerCostPrice <= 0) {
    throw new Error("Supplier cost price must be greater than zero.");
  }
  if (!["PERCENTAGE", "FIXED"].includes(commissionType)) {
    throw new Error("Select a valid commission type.");
  }
  if (commissionValue !== null &&
      (!Number.isFinite(commissionValue) || commissionValue < 0 ||
       (commissionType === "PERCENTAGE" && commissionValue > 100))) {
    throw new Error("Enter a valid commission value.");
  }

  if (!title || !description || !categoryId || !slug) {
    throw new Error("Title, description, category and slug are required.");
  }

  if (!validMoney(price)) {
    throw new Error("Enter a valid product selling price.");
  }

  if (compareAtPrice && !validMoney(compareAtPrice)) {
    throw new Error("Compare-at price must be a positive amount.");
  }

  if (compareAtPrice && Number(compareAtPrice) < Number(price)) {
    throw new Error("Compare-at price cannot be lower than selling price.");
  }

  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
    throw new Error("Tax rate must be between 0 and 100.");
  }

  if (
    !Number.isInteger(weightGrams) ||
    weightGrams < 1 ||
    weightGrams > 100000
  ) {
    throw new Error("Weight must be between 1 and 100000 grams.");
  }

  if (!["MEN", "WOMEN", "UNISEX"].includes(gender)) {
    throw new Error("Select a valid gender.");
  }

  if (!["DRAFT", "ACTIVE", "ARCHIVED"].includes(status)) {
    throw new Error("Select a valid product status.");
  }

  const rawSpecs = isRecord(body.specs) ? body.specs : {};
  const specs = Object.fromEntries(Object.entries(rawSpecs).filter(([key, value]) => typeof value === "string" && key.trim() && key.length <= 80 && value.trim()).slice(0, 30).map(([key, value]) => [key.trim(), String(value).trim().slice(0, 500)]));
  const tags = Array.isArray(body.tags)
    ? body.tags
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 30)
    : [];

  const rawMedia = Array.isArray(body.media) ? body.media : [];

  if (rawMedia.length > 25) {
    throw new Error("A product can have at most 25 media files.");
  }

  const media = rawMedia.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error("Invalid product image entry.");
    }

    const url = text(item.url, 2000);

    // Photos and videos uploaded to our own server are stored as /media/... paths.
    if (!isLocalMediaPath(url)) {
      let parsed: URL;

      try {
        parsed = new URL(url);
      } catch {
        throw new Error("Every product image must have a valid URL.");
      }

      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error("Only HTTP and HTTPS image URLs are supported.");
      }
    }

    const requestedOrder = Number(item.sortOrder);

    const type = text(item.type, 10) || "IMAGE";
    if (type !== "IMAGE" && type !== "VIDEO") throw new Error("Media type must be IMAGE or VIDEO.");
    return {
      type,
      url,
      alt: text(item.alt, 300) || title,
      sortOrder:
        Number.isInteger(requestedOrder) && requestedOrder >= 0
          ? requestedOrder
          : index,
    };
  });

  if (media.filter((item) => item.type === "IMAGE").length > 20) throw new Error("A product can have at most 20 images.");
  if (media.filter((item) => item.type === "VIDEO").length > 5) throw new Error("A product can have at most 5 videos.");

  const rawVariants = Array.isArray(body.variants) ? body.variants : [];

  if (rawVariants.length < 1 || rawVariants.length > 100) {
    throw new Error("Add at least one variant. Maximum 100 variants per product.");
  }

  const variants = rawVariants.map((item) => {
    if (!isRecord(item)) {
      throw new Error("Invalid product variant.");
    }

    const sku = text(item.sku, 100);
    const size = text(item.size, 40) || null;
    const colorName = text(item.colorName, 60) || null;
    const colorHex = text(item.colorHex, 7) || null;
    const variantPrice = text(item.price, 30);
    const variantCompare = text(item.compareAtPrice, 30);
    const stock = Number(item.stock);
    const lowStockThreshold = Number(item.lowStockThreshold ?? 5);

    if (!sku) {
      throw new Error("Every variant needs a SKU.");
    }

    if (
      !Number.isInteger(stock) ||
      stock < 0 ||
      stock > 10000000
    ) {
      throw new Error(`Invalid stock quantity for SKU ${sku}.`);
    }

    if (
      !Number.isInteger(lowStockThreshold) ||
      lowStockThreshold < 0 ||
      lowStockThreshold > 10000000
    ) {
      throw new Error(`Invalid low-stock threshold for SKU ${sku}.`);
    }

    if (variantPrice && !validMoney(variantPrice)) {
      throw new Error(`Invalid price for SKU ${sku}.`);
    }

    if (variantCompare && !validMoney(variantCompare)) {
      throw new Error(`Invalid compare-at price for SKU ${sku}.`);
    }

    const effectivePrice = variantPrice || price;

    if (
      variantCompare &&
      Number(variantCompare) < Number(effectivePrice)
    ) {
      throw new Error(
        `Compare-at price cannot be lower than selling price for SKU ${sku}.`,
      );
    }

    if (colorHex && !/^#[0-9a-fA-F]{6}$/.test(colorHex)) {
      throw new Error(`Invalid colour hex code for SKU ${sku}.`);
    }

    return {
      sku,
      size,
      colorName,
      colorHex,
      price: variantPrice || null,
      compareAtPrice: variantCompare || null,
      stock,
      lowStockThreshold,
      isActive: item.isActive !== false,
    };
  });

  const skuSet = new Set(
    variants.map((variant) => variant.sku.toLowerCase()),
  );

  if (skuSet.size !== variants.length) {
    throw new Error("Variant SKUs must be unique within this product.");
  }

  const rich = parseRichContent(body.richContent, safeImageUrl, safeVideoUrl);
  if (!rich.ok) throw new Error(rich.error);

  return {
    title,
    description,
    sellerId,
    pickupAddressId,
    sellerCostPrice: String(sellerCostPrice),
    commissionType,
    commissionValue: commissionValue === null ? null : String(commissionValue),
    categoryId,
    brandId,
    slug,
    price,
    compareAtPrice: compareAtPrice || null,
    taxRate: String(taxRate),
    weightGrams,
    gender,
    status,
    tags,
    specs,
    hsnCode: text(body.hsnCode, 30) || null,
    badge: text(body.badge, 50) || null,
    metaTitle: text(body.metaTitle, 180) || null,
    metaDescription: text(body.metaDescription, 500) || null,
    isFeatured: body.isFeatured === true,
    isTrending: body.isTrending === true,
    isNewArrival: body.isNewArrival === true,
    isBestSeller: body.isBestSeller === true,
    media,
    variants,
    richContent: rich.blocks,
  };
}

async function uniqueSlug(slug: string) {
  let candidate = slug;
  let suffix = 1;

  while (true) {
    const existing = await db.product.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!existing) return candidate;

    suffix += 1;
    candidate = `${slug}-${suffix}`;
  }
}

export async function GET() {
  const owner = await getOwnerSession();

  if (!owner) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401 },
    );
  }

  try {
    const [products, categories, brands] = await Promise.all([
      db.product.findMany({
        where: { deletedAt: null },
        orderBy: { updatedAt: "desc" },
        take: 300,
        include: {
          category: {
            select: { id: true, name: true },
          },
          brand: {
            select: { id: true, name: true },
          },
          media: {
            orderBy: { sortOrder: "asc" },
          },
          variants: {
            orderBy: { sku: "asc" },
          },
        },
      }),

      db.category.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          parentId: true,
        },
      }),

      db.brand.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
        },
      }),

    ]);

    return NextResponse.json({
      products,
      categories,
      brands,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load product administration data." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();

  if (!owner) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401 },
    );
  }

  if (!validOrigin(request)) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403 },
    );
  }

  try {
    const body: unknown = await request.json();

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Invalid product request." },
        { status: 400 },
      );
    }

    const data = parseProduct(body);

    const [category, brand] = await Promise.all([
      db.category.findFirst({
        where: {
          id: data.categoryId,
          isActive: true,
        },
        select: { id: true },
      }),

      data.brandId
        ? db.brand.findUnique({
            where: { id: data.brandId },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);

    if (!category) {
      return NextResponse.json(
        { error: "Selected category is inactive or does not exist." },
        { status: 400 },
      );
    }

    if (data.brandId && !brand) {
      return NextResponse.json(
        { error: "Selected brand does not exist." },
        { status: 400 },
      );
    }

    const [seller, pickupAddress] = await Promise.all([
      db.seller.findUnique({
        where: { id: data.sellerId },
        select: { id: true, status: true },
      }),
      db.pickupAddress.findUnique({
        where: { id: data.pickupAddressId },
        select: { id: true, sellerId: true, isActive: true },
      }),
    ]);

    if (!seller || seller.status !== "ACTIVE") {
      return NextResponse.json({ error: "Selected supplier is inactive or unavailable." }, { status: 400 });
    }
    if (!pickupAddress || !pickupAddress.isActive || pickupAddress.sellerId !== seller.id) {
      return NextResponse.json({ error: "Select an active pickup address belonging to the selected supplier." }, { status: 400 });
    }

    const slug = await uniqueSlug(data.slug);

    const product = await db.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          title: data.title,
          slug,
          description: data.description,
          specs: data.specs,
          richContent: data.richContent,
          categoryId: data.categoryId,
          brandId: data.brandId,
          sellerId: data.sellerId,
          pickupAddressId: data.pickupAddressId,
          sellerCostPrice: data.sellerCostPrice,
          commissionType: data.commissionType as "PERCENTAGE" | "FIXED",
          commissionValue: data.commissionValue,
          gender: data.gender as "MEN" | "WOMEN" | "UNISEX",
          hsnCode: data.hsnCode,
          tags: data.tags,
          price: data.price,
          compareAtPrice: data.compareAtPrice,
          taxRate: data.taxRate,
          weightGrams: data.weightGrams,
          status: data.status as "DRAFT" | "ACTIVE" | "ARCHIVED",
          isFeatured: data.isFeatured,
          isTrending: data.isTrending,
          isNewArrival: data.isNewArrival,
          isBestSeller: data.isBestSeller,
          badge: data.badge,
          metaTitle: data.metaTitle,
          metaDescription: data.metaDescription,
          media: {
            create: data.media.map((item) => ({
              type: item.type as "IMAGE" | "VIDEO",
              url: item.url,
              alt: item.alt,
              angle: "FRONT",
              sortOrder: item.sortOrder,
            })),
          },
        },
      });

      for (const variant of data.variants) {
        const createdVariant = await tx.productVariant.create({
          data: {
            productId: created.id,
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
            type: "OPENING_BALANCE",
            reason: "Opening stock when product was created",
            idempotencyKey: `variant-create:${createdVariant.id}`,
            actorId: owner.id,
          });
        }
      }

      return created;
    });

    return NextResponse.json(
      {
        product,
        message: "Product created successfully.",
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create product.";

    if (
      message.includes("Unique constraint") ||
      message.includes("P2002")
    ) {
      return NextResponse.json(
        { error: "A product or variant with this identifier already exists." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { error: message },
      { status: 400 },
    );
  }
}


