import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const [products, sellers] = await Promise.all([
      db.product.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          title: true,
          slug: true,
          price: true,
          status: true,
          sellerId: true,
          pickupAddressId: true,
          sellerCostPrice: true,
          commissionType: true,
          commissionValue: true,
        },
        orderBy: { updatedAt: "desc" },
        take: 500,
      }),
      db.seller.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          businessName: true,
          status: true,
          commissionType: true,
          commissionValue: true,
          pickupAddresses: {
            where: { isActive: true },
            orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
            select: {
              id: true,
              label: true,
              contactName: true,
              phone: true,
              line1: true,
              city: true,
              state: true,
              pincode: true,
              isDefault: true,
            },
          },
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      products: products.map((product) => ({
        ...product,
        price: Number(product.price),
        sellerCostPrice: product.sellerCostPrice === null ? "" : Number(product.sellerCostPrice),
        commissionValue: product.commissionValue === null ? "" : Number(product.commissionValue),
      })),
      sellers: sellers.map((seller) => ({
        ...seller,
        commissionValue: seller.commissionValue === null ? 0 : Number(seller.commissionValue),
      })),
    });
  } catch {
    return NextResponse.json({ success: false, error: "Could not load product assignments." }, { status: 500 });
  }
}

const assignmentSchema = z.object({
  productId: z.string().min(1),
  sellerId: z.string().min(1),
  pickupAddressId: z.string().min(1),
  sellerCostPrice: z.coerce.number().positive().max(100000000),
  commissionType: z.enum(["PERCENTAGE", "FIXED"]),
  commissionValue: z.coerce.number().min(0).max(100000000),
});

export async function PATCH(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!validOrigin(request)) return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });

  try {
    const parsed = assignmentSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid assignment." }, { status: 400 });
    }

    const data = parsed.data;
    if (data.commissionType === "PERCENTAGE" && data.commissionValue > 100) {
      return NextResponse.json({ success: false, error: "Percentage commission cannot exceed 100%." }, { status: 400 });
    }

    const [product, seller, address] = await Promise.all([
      db.product.findUnique({ where: { id: data.productId }, select: { id: true, deletedAt: true } }),
      db.seller.findUnique({ where: { id: data.sellerId }, select: { id: true, status: true } }),
      db.pickupAddress.findUnique({
        where: { id: data.pickupAddressId },
        select: { id: true, sellerId: true, isActive: true },
      }),
    ]);

    if (!product || product.deletedAt) {
      return NextResponse.json({ success: false, error: "Product not found." }, { status: 404 });
    }
    if (!seller || seller.status !== "ACTIVE") {
      return NextResponse.json({ success: false, error: "Select an active seller." }, { status: 400 });
    }
    if (!address || !address.isActive || address.sellerId !== seller.id) {
      return NextResponse.json({ success: false, error: "Pickup address must be active and belong to the selected seller." }, { status: 400 });
    }

    const updated = await db.product.update({
      where: { id: product.id },
      data: {
        sellerId: seller.id,
        pickupAddressId: address.id,
        sellerCostPrice: data.sellerCostPrice,
        commissionType: data.commissionType,
        commissionValue: data.commissionValue,
      },
      select: {
        id: true,
        title: true,
        sellerId: true,
        pickupAddressId: true,
        sellerCostPrice: true,
        commissionType: true,
        commissionValue: true,
      },
    });

    return NextResponse.json({
      success: true,
      product: {
        ...updated,
        sellerCostPrice: Number(updated.sellerCostPrice),
        commissionValue: updated.commissionValue === null ? null : Number(updated.commissionValue),
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: "Assignment could not be saved." }, { status: 500 });
  }
}
