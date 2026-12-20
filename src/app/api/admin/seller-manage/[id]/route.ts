import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { EMPTY_SALES, sellerSales30 } from "@/lib/seller-manage-sales";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Owner only. Full seller detail plus every product this seller has added.
// Bank account number and PAN are never returned; only the last 4 digits of the account.
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;

  const seller = await db.seller.findUnique({
    where: { id },
    select: {
      id: true, name: true, businessName: true, email: true, phone: true, gstin: true, status: true,
      commissionType: true, commissionValue: true, settlementMode: true, createdAt: true, approvedAt: true, notes: true,
      bankAccountHolder: true, bankAccountLast4: true, bankIfsc: true,
      user: { select: { email: true, name: true } },
      _count: { select: { pickupAddresses: true } },
    },
  });
  if (!seller) return NextResponse.json({ error: "Seller not found." }, { status: 404 });

  const products = await db.product.findMany({
    where: { sellerId: id, deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: {
      id: true, title: true, status: true, price: true, sellerCostPrice: true, reviewNote: true,
      createdAt: true, updatedAt: true,
      category: { select: { name: true } },
      variants: { select: { sku: true, stock: true } },
      _count: { select: { media: true } },
    },
  });

  const [sales, activity] = await Promise.all([
    sellerSales30(id),
    db.auditLog.findMany({
      where: {
        OR: [
          { entity: "Seller", entityId: id },
          { entity: "Product", entityId: { in: products.map((product) => product.id) } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 60,
      select: { action: true, entity: true, entityId: true, after: true, createdAt: true, actor: { select: { email: true } } },
    }),
  ]);

  return NextResponse.json({
    sales30: sales.get(id) ?? EMPTY_SALES,
    activity: activity.map((entry) => ({
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      after: entry.after,
      createdAt: entry.createdAt.toISOString(),
      actor: entry.actor?.email ?? "Owner",
    })),
    seller: {
      id: seller.id,
      name: seller.name,
      businessName: seller.businessName,
      email: seller.email,
      phone: seller.phone,
      gstin: seller.gstin,
      status: seller.status,
      commissionType: seller.commissionType,
      commissionValue: seller.commissionValue?.toString() ?? null,
      settlementMode: seller.settlementMode,
      createdAt: seller.createdAt.toISOString(),
      approvedAt: seller.approvedAt?.toISOString() ?? null,
      notes: seller.notes,
      loginEmail: seller.user?.email ?? null,
      loginName: seller.user?.name ?? null,
      pickupCount: seller._count.pickupAddresses,
      lastProductAt: products.length ? products[0]?.createdAt.toISOString() ?? null : null,
      counts: {
        total: products.length,
        ACTIVE: products.filter((product) => product.status === "ACTIVE").length,
        PENDING_APPROVAL: products.filter((product) => product.status === "PENDING_APPROVAL").length,
        DRAFT: products.filter((product) => product.status === "DRAFT").length,
        ARCHIVED: products.filter((product) => product.status === "ARCHIVED").length,
      },
      sales30: sales.get(id) ?? EMPTY_SALES,
      bankAccountHolder: seller.bankAccountHolder,
      bankAccountLast4: seller.bankAccountLast4,
      bankIfsc: seller.bankIfsc,
    },
    products: products.map((product) => ({
      id: product.id,
      title: product.title,
      status: product.status,
      price: product.price.toString(),
      sellerCostPrice: product.sellerCostPrice?.toString() ?? null,
      reviewNote: product.reviewNote,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
      category: product.category?.name ?? null,
      skus: product.variants.map((variant) => variant.sku),
      skuCount: product.variants.length,
      stock: product.variants.reduce((sum, variant) => sum + variant.stock, 0),
      mediaCount: product._count.media,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}

const statusSchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE"]),
  archiveLiveProducts: z.boolean().optional(),
});

// Activate or deactivate a seller. Deactivating blocks the seller portal.
// Their live products are only archived when the owner ticks that option.
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { id } = await context.params;

  const parsed = statusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { status, archiveLiveProducts } = parsed.data;

  const seller = await db.seller.findUnique({ where: { id }, select: { id: true } });
  if (!seller) return NextResponse.json({ error: "Seller not found." }, { status: 404 });

  const archived = await db.$transaction(async (tx) => {
    await tx.seller.update({ where: { id }, data: { status } });
    let count = 0;
    if (status === "INACTIVE" && archiveLiveProducts) {
      const result = await tx.product.updateMany({ where: { sellerId: id, status: "ACTIVE", deletedAt: null }, data: { status: "ARCHIVED" } });
      count = result.count;
    }
    await tx.auditLog.create({
      data: { actorId: owner.id, action: status === "ACTIVE" ? "SELLER_ACTIVATED" : "SELLER_DEACTIVATED", entity: "Seller", entityId: id, after: { archivedProducts: count } },
    });
    return count;
  });

  return NextResponse.json({ ok: true, status, archivedProducts: archived });
}
