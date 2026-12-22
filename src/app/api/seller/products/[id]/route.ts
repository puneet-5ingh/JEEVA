import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { getSellerPortalSettings } from "@/lib/seller-portal-settings";
import { ownedImageUrl, productSchema } from "@/lib/seller-product-input";
import { parseRichContent } from "@/lib/rich-content";
import { blockingIssues, checkListing } from "@/lib/listing-checks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Sellers can edit a product only while it is a draft or waiting for approval.
// Saving sends it back for JEEVA review. Live products are changed by the JEEVA team.
// Photos and variants are not changed by this endpoint yet.
const editSchema = productSchema.omit({ media: true, variants: true });

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Please sign in to continue." }, { status: 401 });
  const seller = await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, status: true } });
  if (!seller || seller.status !== "ACTIVE") return NextResponse.json({ error: "This account is not an active seller." }, { status: 403 });
  if (!(await getSellerPortalSettings()).submissionsEnabled) {
    return NextResponse.json({ error: "Product changes are paused by JEEVA right now." }, { status: 403 });
  }

  const { id } = await context.params;
  const product = await db.product.findFirst({
    where: { id, sellerId: seller.id, deletedAt: null },
    select: { id: true, status: true },
  });
  if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  if (product.status !== "DRAFT" && product.status !== "PENDING_APPROVAL") {
    return NextResponse.json({ error: "Live products cannot be edited here. Contact the JEEVA team for changes." }, { status: 409 });
  }

  const raw = await request.json().catch(() => null);
  const parsed = editSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid product details." }, { status: 400 });
  const data = parsed.data;
  const richRaw = raw && typeof raw === "object" ? (raw as { richContent?: unknown }).richContent : undefined;
  const rich = richRaw === undefined ? null : parseRichContent(richRaw, ownedImageUrl);
  if (rich && !rich.ok) return NextResponse.json({ error: rich.error }, { status: 400 });

  const current = await db.product.findUnique({ where: { id }, select: { sellerCostPrice: true } });
  const cost = Number(data.sellerCostPrice);
  const price = Number(data.price);
  if (price < cost) return NextResponse.json({ error: "Selling price cannot be lower than your cost price." }, { status: 400 });
  if (data.compareAtPrice && Number(data.compareAtPrice) < price) {
    return NextResponse.json({ error: "Compare-at price must be greater than or equal to the selling price." }, { status: 400 });
  }

  const blocked = blockingIssues(checkListing({
    title: data.title, description: data.description, imageCount: 3, specCount: 1, price, variants: [], weightGrams: data.weightGrams,
  }));
  if (blocked.length) return NextResponse.json({ error: blocked.map((issue) => issue.message).join(" ") }, { status: 400 });

  const [category, brand] = await Promise.all([
    db.category.findFirst({ where: { id: data.categoryId, isActive: true }, select: { id: true } }),
    data.brandId ? db.brand.findUnique({ where: { id: data.brandId }, select: { id: true } }) : Promise.resolve(null),
  ]);
  if (!category) return NextResponse.json({ error: "Select a valid category." }, { status: 400 });
  if (data.brandId && !brand) return NextResponse.json({ error: "Select a valid brand." }, { status: 400 });

  const specs = Object.fromEntries(Object.entries(data.specs ?? {}).filter(([key, value]) => key.trim() && value.trim()).slice(0, 30));
  const tags = (data.tags ?? []).slice(0, 30);
  void current;

  try {
    await db.$transaction([
      db.product.update({
        where: { id },
        data: {
          title: data.title,
          description: data.description,
          categoryId: data.categoryId,
          brandId: data.brandId || null,
          gender: data.gender,
          tags,
          specs,
          ...(rich && rich.ok ? { richContent: rich.blocks } : {}),
          price: data.price,
          compareAtPrice: data.compareAtPrice || null,
          sellerCostPrice: data.sellerCostPrice,
          weightGrams: data.weightGrams,
          metaTitle: data.metaTitle || null,
          metaDescription: data.metaDescription || null,
          status: "PENDING_APPROVAL",
          reviewNote: null,
        },
      }),
      db.auditLog.create({
        data: { actorId: customer.id, action: "SELLER_PRODUCT_UPDATED", entity: "Product", entityId: id, after: { previousStatus: product.status } },
      }),
    ]);
  } catch {
    return NextResponse.json({ error: "Changes could not be saved. Please try again." }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    status: "PENDING_APPROVAL",
    message: "Changes saved and sent to JEEVA for review. Photo and variant changes are not applied by this step yet.",
  });
}
