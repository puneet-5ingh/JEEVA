import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { adjustOnHand, defaultWarehouseId, ensureStockRow } from "@/lib/inventory/stock-engine";
import { getSellerPortalSettings } from "@/lib/seller-portal-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function activeSeller() {
  const customer = await getCustomerSession();
  if (!customer) return { error: NextResponse.json({ error: "Please sign in to continue." }, { status: 401 }) } as const;
  const seller = await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, status: true } });
  if (!seller || seller.status !== "ACTIVE") return { error: NextResponse.json({ error: "This account is not an active seller." }, { status: 403 }) } as const;
  return { customer, seller } as const;
}

// Stock for this seller's own variants only, with the recent ledger for those variants.
export async function GET() {
  const session = await activeSeller();
  if ("error" in session) return session.error;

  const variants = await db.productVariant.findMany({
    where: { product: { sellerId: session.seller.id, deletedAt: null } },
    orderBy: [{ product: { title: "asc" } }, { sku: "asc" }],
    take: 500,
    select: {
      id: true, sku: true, size: true, colorName: true, stock: true, lowStockThreshold: true, isActive: true,
      product: { select: { id: true, title: true, status: true } },
    },
  });
  const ids = variants.map((variant) => variant.id);

  const [warehouse, ledger] = await Promise.all([
    ids.length ? db.variantWarehouseStock.findMany({ where: { variantId: { in: ids } }, select: { variantId: true, onHand: true, reserved: true, damaged: true } }) : Promise.resolve([]),
    ids.length ? db.inventoryLedgerEntry.findMany({
      where: { variantId: { in: ids } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { createdAt: true, type: true, delta: true, previousOnHand: true, newOnHand: true, reason: true, variantId: true },
    }) : Promise.resolve([]),
  ]);

  const stockByVariant = new Map<string, { onHand: number; reserved: number; damaged: number }>();
  for (const row of warehouse) {
    const existing = stockByVariant.get(row.variantId) ?? { onHand: 0, reserved: 0, damaged: 0 };
    existing.onHand += row.onHand;
    existing.reserved += row.reserved;
    existing.damaged += row.damaged;
    stockByVariant.set(row.variantId, existing);
  }
  const skuByVariant = new Map(variants.map((variant) => [variant.id, variant.sku]));

  return NextResponse.json({
    variants: variants.map((variant) => {
      const stock = stockByVariant.get(variant.id) ?? { onHand: 0, reserved: 0, damaged: 0 };
      return {
        id: variant.id,
        sku: variant.sku,
        size: variant.size,
        colorName: variant.colorName,
        productId: variant.product.id,
        productTitle: variant.product.title,
        productStatus: variant.product.status,
        isActive: variant.isActive,
        listedStock: variant.stock,
        onHand: stock.onHand,
        reserved: stock.reserved,
        damaged: stock.damaged,
        lowStockThreshold: variant.lowStockThreshold,
      };
    }),
    ledger: ledger.map((entry) => ({
      createdAt: entry.createdAt.toISOString(),
      sku: skuByVariant.get(entry.variantId) ?? "",
      type: entry.type,
      delta: entry.delta,
      previousOnHand: entry.previousOnHand,
      newOnHand: entry.newOnHand,
      reason: entry.reason,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}

const adjustSchema = z.object({
  variantId: z.string().min(1).max(100),
  delta: z.number().int().min(-100000).max(100000).refine((value) => value !== 0, "Enter a quantity other than zero."),
  reason: z.string().trim().min(3, "Write a short reason (at least 3 characters).").max(200),
});

// Seller stock change for their own variant. Goes through the same concurrency-safe engine and ledger as the owner.
export async function POST(request: NextRequest) {
  const session = await activeSeller();
  if ("error" in session) return session.error;
  if (!(await getSellerPortalSettings()).submissionsEnabled) {
    return NextResponse.json({ error: "Stock changes are paused by JEEVA right now." }, { status: 403 });
  }

  const parsed = adjustSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const { variantId, delta, reason } = parsed.data;

  const owned = await db.productVariant.findFirst({
    where: { id: variantId, product: { sellerId: session.seller.id, deletedAt: null } },
    select: { id: true },
  });
  if (!owned) return NextResponse.json({ error: "Variant not found." }, { status: 404 });

  try {
    await db.$transaction(async (tx) => {
      const warehouseId = await defaultWarehouseId(tx);
      await ensureStockRow(tx, variantId, warehouseId);
      await adjustOnHand(tx, {
        variantId,
        warehouseId,
        delta,
        type: delta > 0 ? "MANUAL_INCREASE" : "MANUAL_DECREASE",
        reason,
        idempotencyKey: `seller-adjust:${randomBytes(12).toString("hex")}`,
        actorId: session.customer.id,
      });
      await tx.auditLog.create({
        data: { actorId: session.customer.id, action: "SELLER_STOCK_ADJUSTED", entity: "ProductVariant", entityId: variantId, after: { delta, reason } },
      });
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "ADJUSTMENT_WOULD_BREAK_RESERVATIONS") {
      return NextResponse.json({ error: "This change would take stock below reserved or damaged units." }, { status: 409 });
    }
    if (code === "RESERVATION_OUT_OF_SYNC") {
      return NextResponse.json({ error: "Stock is being updated by an order right now. Please try again." }, { status: 409 });
    }
    return NextResponse.json({ error: "Stock could not be updated. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, message: "Stock updated." });
}
