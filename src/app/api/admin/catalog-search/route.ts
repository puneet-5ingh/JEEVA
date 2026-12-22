import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

/** Product picker for deals and collections: live and draft products by title, slug or SKU. */
export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("error" in auth) return auth.error;
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  const products = await db.product.findMany({
    where: {
      deletedAt: null,
      status: { in: ["ACTIVE", "DRAFT", "PENDING_APPROVAL"] },
      ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }, { variants: { some: { sku: { contains: q, mode: "insensitive" } } } }] } : {}),
    },
    orderBy: [{ status: "asc" }, { salesCount: "desc" }, { createdAt: "desc" }],
    take: 20,
    select: { id: true, title: true, slug: true, status: true, price: true, sellerCostPrice: true, media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
  });
  return NextResponse.json({
    products: products.map((p) => ({ id: p.id, title: p.title, slug: p.slug, status: p.status, price: p.price.toString(), sellerCostPrice: p.sellerCostPrice?.toString() ?? null, image: p.media[0]?.url ?? null })),
  });
}
