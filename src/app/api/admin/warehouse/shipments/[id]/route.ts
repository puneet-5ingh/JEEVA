import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdminPermission } from "@/lib/admin-guard";
import {
  completePick,
  packParcel,
  PACK_LIMITS,
  reportShort,
  scanUnit,
  SHORT_REASONS,
  startPick,
  WarehouseError,
} from "@/lib/warehouse/pick-pack";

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

const dimension = (limits: { min: number; max: number }) => z.number().int().min(limits.min).max(limits.max);

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("scan"), sku: z.string().trim().min(1).max(80) }),
  z.object({
    action: z.literal("short"),
    sku: z.string().trim().min(1).max(80),
    qty: z.number().int().min(1).max(500),
    reason: z.enum(SHORT_REASONS),
    note: z.string().trim().max(300).optional(),
  }),
  z.object({ action: z.literal("complete") }),
  z.object({
    action: z.literal("pack"),
    weightGrams: dimension(PACK_LIMITS.weightGrams),
    lengthCm: dimension(PACK_LIMITS.lengthCm),
    breadthCm: dimension(PACK_LIMITS.breadthCm),
    heightCm: dimension(PACK_LIMITS.heightCm),
    note: z.string().trim().max(300).optional(),
  }),
]);

/**
 * Warehouse actions on one parcel. Staff need warehouse:operate. Each action runs in one
 * Serializable transaction, so two people cannot pick or pack the same unit twice.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminPermission("warehouse:operate");
  if (guard.error) return guard.error;
  if (!validOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Invalid warehouse action." }, { status: 400 });
  const input = parsed.data;
  const actorId = guard.actor.id;

  try {
    const result = await db.$transaction(
      async (tx) => {
        if (input.action === "start") {
          const outcome = await startPick(tx, { shipmentId: id, actorId });
          return { message: "Picking started.", status: outcome.status };
        }

        if (input.action === "scan") {
          const outcome = await scanUnit(tx, { shipmentId: id, sku: input.sku });
          return { message: `${outcome.title}: ${outcome.pickedQty} of ${outcome.expectedQty} picked.`, status: "PICKING" };
        }

        if (input.action === "short") {
          const outcome = await reportShort(tx, {
            shipmentId: id,
            sku: input.sku,
            qty: input.qty,
            reason: input.reason,
            note: input.note?.trim() || null,
            actorId,
          });
          await tx.auditLog.create({
            data: {
              actorId,
              action: "WAREHOUSE_SHORT_PICK_REPORTED",
              entity: "Shipment",
              entityId: id,
              after: { exceptionId: outcome.exceptionId, sku: outcome.sku, shortQty: outcome.shortQty, reason: input.reason },
            },
          });
          return {
            message: `Missing item recorded: ${outcome.shortQty} unit(s) of ${outcome.sku}. The order is on exception until resolved.`,
            status: "PICKING",
          };
        }

        if (input.action === "complete") {
          const outcome = await completePick(tx, { shipmentId: id, actorId });
          await tx.auditLog.create({
            data: { actorId, action: "WAREHOUSE_PICK_VERIFIED", entity: "Shipment", entityId: id, after: { status: outcome.status } },
          });
          return { message: "Picking verified. Ready to pack.", status: outcome.status };
        }

        const dims = {
          weightGrams: input.weightGrams,
          lengthCm: input.lengthCm,
          breadthCm: input.breadthCm,
          heightCm: input.heightCm,
        };
        const outcome = await packParcel(tx, { shipmentId: id, actorId, dims, note: input.note?.trim() || null });
        await tx.auditLog.create({
          data: {
            actorId,
            action: "WAREHOUSE_PARCEL_PACKED",
            entity: "Shipment",
            entityId: id,
            after: { ...dims, status: outcome.status, orderReadyForPickup: outcome.orderReadyForPickup },
          },
        });
        return {
          message: outcome.orderReadyForPickup
            ? "Parcel packed. All parcels of this order are packed, so the order is ready for courier pickup."
            : "Parcel packed. Book the courier next.",
          status: outcome.status,
        };
      },
      { isolationLevel: "Serializable", maxWait: 10000, timeout: 20000 },
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof WarehouseError) {
      return NextResponse.json({ ok: false, error: error.message, code: error.code }, { status: error.status });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034")) {
      return NextResponse.json(
        { ok: false, error: "Another warehouse update happened at the same time. Refresh and try again." },
        { status: 409 },
      );
    }
    console.error("Warehouse action failed:", error);
    return NextResponse.json({ ok: false, error: "Unable to save this warehouse action." }, { status: 500 });
  }
}
