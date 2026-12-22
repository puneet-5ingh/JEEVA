import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, requireOwner } from "@/lib/admin-api";
import { dealSchema, dealStatus } from "@/lib/deals-admin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("error" in auth) return auth.error;
  const deals = await db.flashSale.findMany({
    orderBy: [{ endsAt: "desc" }],
    take: 200,
    select: {
      id: true, name: true, discountPercent: true, startsAt: true, endsAt: true, isActive: true,
      products: { select: { product: { select: { id: true, title: true, slug: true, status: true, price: true, sellerCostPrice: true } } } },
    },
  });
  const now = new Date();
  return NextResponse.json({
    deals: deals.map((d) => ({
      id: d.id, name: d.name, discountPercent: Number(d.discountPercent), startsAt: d.startsAt, endsAt: d.endsAt, isActive: d.isActive, status: dealStatus(d, now),
      products: d.products.map(({ product }) => ({ id: product.id, title: product.title, slug: product.slug, status: product.status, price: product.price.toString(), sellerCostPrice: product.sellerCostPrice?.toString() ?? null })),
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const parsed = dealSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the deal details.");
  const data = parsed.data;
  if (data.endsAt <= data.startsAt) return badRequest("The deal must end after it starts.");
  if (data.endsAt <= new Date()) return badRequest("The end time is already in the past.");
  const ids = [...new Set(data.productIds)];
  const found = await db.product.count({ where: { id: { in: ids }, deletedAt: null } });
  if (found !== ids.length) return badRequest("One of the products no longer exists.");
  const deal = await db.$transaction(async (tx) => {
    const created = await tx.flashSale.create({
      data: { name: data.name, discountPercent: data.discountPercent.toFixed(2), startsAt: data.startsAt, endsAt: data.endsAt, isActive: data.isActive, products: { create: ids.map((productId) => ({ productId })) } },
      select: { id: true },
    });
    await tx.auditLog.create({ data: { actorId: auth.owner.id, action: "DEAL_CREATED", entity: "FlashSale", entityId: created.id, after: { name: data.name, discountPercent: data.discountPercent, startsAt: data.startsAt, endsAt: data.endsAt, products: ids.length } } });
    return created;
  });
  return NextResponse.json({ ok: true, id: deal.id }, { status: 201 });
}
