import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

function validOrigin(request: NextRequest) {
  const appUrl = process.env.APP_URL;
  const origin = request.headers.get("origin");
  if (!appUrl || !origin) return false;
  try { return new URL(origin).origin === new URL(appUrl).origin; } catch { return false; }
}

export async function POST(request: NextRequest) {
  try {
    const owner = await getOwnerSession();
    if (!owner) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    if (!validOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

    const body = await request.json() as { variantId?: unknown; delta?: unknown; note?: unknown };
    const variantId = typeof body.variantId === "string" ? body.variantId.trim() : "";
    const delta = Number(body.delta);
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";
    if (!variantId || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000) {
      return NextResponse.json({ error: "Choose a variant and enter a non-zero whole-number stock adjustment (maximum 100,000)." }, { status: 400 });
    }
    if (!note) return NextResponse.json({ error: "Enter a reason for this stock adjustment." }, { status: 400 });

    const result = await db.$transaction(async (tx) => {
      const before = await tx.productVariant.findFirst({
        where: { id: variantId, product: { deletedAt: null } },
        select: { id: true, sku: true, stock: true, productId: true },
      });
      if (!before) throw new Error("Variant not found.");
      const changed = await tx.productVariant.updateMany({
        where: { id: variantId, stock: { gte: delta < 0 ? Math.abs(delta) : 0 } },
        data: { stock: { increment: delta } },
      });
      if (changed.count !== 1) throw new Error("Insufficient stock or concurrent update. Refresh and try again.");
      const after = await tx.productVariant.findUniqueOrThrow({
        where: { id: variantId },
        select: { id: true, sku: true, stock: true, productId: true },
      });
      const movement = await tx.inventoryMovement.create({
        data: { variantId, delta, reason: "ADMIN_ADJUSTMENT", actorId: owner.id },
      });
      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: "INVENTORY_ADJUSTMENT",
          entity: "ProductVariant",
          entityId: variantId,
          before: { stock: before.stock, sku: before.sku },
          after: { stock: after.stock, sku: after.sku, delta, note },
        },
      });
      return { variant: after, movement };
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to adjust stock.";
    return NextResponse.json({ error: message }, { status: message.includes("not found") ? 404 : 400 });
  }
}

export async function GET(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const variantId = request.nextUrl.searchParams.get("variantId")?.trim();
  if (!variantId) return NextResponse.json({ error: "Variant ID is required." }, { status: 400 });
  const variant = await db.productVariant.findFirst({
    where: { id: variantId, product: { deletedAt: null } },
    select: { id: true },
  });
  if (!variant) return NextResponse.json({ error: "Variant not found." }, { status: 404 });
  const movements = await db.inventoryMovement.findMany({
    where: { variantId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, delta: true, reason: true, orderId: true, actorId: true, createdAt: true },
  });
  const notes = await db.auditLog.findMany({
    where: { entity: "ProductVariant", entityId: variantId, action: "INVENTORY_ADJUSTMENT" },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { after: true, createdAt: true },
  });
  return NextResponse.json({ movements, notes });
}
