import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { blockingIssues, checkListing } from "@/lib/listing-checks";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

const actionSchema = z.object({
  id: z.string().min(1).max(100),
  action: z.enum(["approve", "reject"]),
  note: z.string().trim().max(500).optional(),
});

export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const products = await db.product.findMany({
    where: { status: "PENDING_APPROVAL", deletedAt: null },
    select: {
      id: true,
      title: true,
      price: true,
      sellerCostPrice: true,
      createdAt: true,
      seller: { select: { name: true, businessName: true } },
      description: true,
      specs: true,
      weightGrams: true,
      variants: { select: { stock: true, size: true, colorName: true } },
      _count: { select: { media: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  return NextResponse.json({ products: products.map(({ description, specs, weightGrams, ...product }) => ({
    ...product,
    price: product.price.toString(),
    sellerCostPrice: product.sellerCostPrice?.toString() ?? null,
    issues: checkListing({
      title: product.title,
      description,
      imageCount: product._count.media,
      specCount: Object.keys((specs ?? {}) as Record<string, unknown>).length,
      price: Number(product.price),
      variants: product.variants,
      weightGrams,
    }),
  })) });
}

export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!validOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { id, action, note } = parsed.data;

  if (action === "reject" && !note) return NextResponse.json({ error: "Write a short reason for the seller." }, { status: 400 });

  const product = await db.product.findUnique({ where: { id }, select: { status: true, sellerId: true } });
  if (!product || product.status !== "PENDING_APPROVAL" || !product.sellerId) {
    return NextResponse.json({ error: "This product is not waiting for approval." }, { status: 404 });
  }

  if (action === "approve") {
    const imageCount = await db.productMedia.count({ where: { productId: id, type: "IMAGE" } });
    if (imageCount === 0) return NextResponse.json({ error: "Add at least one product image before approving." }, { status: 400 });
    const text = await db.product.findUnique({ where: { id }, select: { title: true, description: true, weightGrams: true } });
    const blocked = text ? blockingIssues(checkListing({ title: text.title, description: text.description, imageCount, specCount: 1, price: 100, variants: [], weightGrams: text.weightGrams })) : [];
    if (blocked.length) return NextResponse.json({ error: `Auto-check blocked this listing: ${blocked.map((issue) => issue.message).join(" ")} Reject it with a note instead.` }, { status: 409 });
  }

  await db.product.update({
    where: { id },
    data: action === "approve" ? { status: "ACTIVE", reviewNote: null } : { status: "DRAFT", reviewNote: note },
  });
  return NextResponse.json({ ok: true, status: action === "approve" ? "ACTIVE" : "DRAFT" });
}
