import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { isSameOriginRequest } from "@/lib/request-origin";
import { OfferCodeTakenError, offerFitsPrice, offerInputSchema, offerWithinCost, saveProductOffer } from "@/lib/seller-offers";

export const dynamic = "force-dynamic";

// A seller adds or changes the automatic offer on one of their own products (live or not).
// The offer always goes to JEEVA for approval before it changes any price.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const { id } = await params;

  const parsed = offerInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Offer details are not valid." }, { status: 400 });

  const product = await db.product.findFirst({
    where: { id, sellerId: auth.seller.id, deletedAt: null },
    select: { id: true, price: true, sellerCostPrice: true, variants: { where: { isActive: true }, select: { price: true } } },
  });
  if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });

  const prices = [Number(product.price), ...product.variants.map((variant) => (variant.price === null ? Number(product.price) : Number(variant.price)))];
  const problem = offerFitsPrice(parsed.data, Math.min(...prices))
    ?? (product.sellerCostPrice === null ? null : offerWithinCost(parsed.data, Math.max(...prices), Number(product.sellerCostPrice)));
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  try {
    const promotion = await saveProductOffer(auth.seller.id, product.id, parsed.data);
    const how = parsed.data.code ? `when buyers enter ${parsed.data.code}` : "automatically";
    return NextResponse.json({ ok: true, promotion, message: `Offer sent to JEEVA for approval. Once approved it applies at checkout ${how}.` }, { status: 201 });
  } catch (error) {
    if (error instanceof OfferCodeTakenError) return NextResponse.json({ error: error.message }, { status: 409 });
    throw error;
  }
}
