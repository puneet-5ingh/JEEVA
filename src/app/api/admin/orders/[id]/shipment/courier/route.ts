import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdminPermission } from "@/lib/admin-guard";
import { isSameOriginRequest } from "@/lib/request-origin";
import {
  bookShipment,
  cancelBooking,
  generateLabel,
  generateManifest,
  resetCancelledBooking,
} from "@/lib/fulfilment/booking";
import { syncShipmentTracking } from "@/lib/fulfilment/tracking-sync";
import { submitNdrAction } from "@/lib/fulfilment/ndr";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("book"),
    shipmentId: z.string().min(1).max(100),
    weightGrams: z.number().int().min(1).max(100000).optional(),
    lengthCm: z.number().int().min(1).max(300).optional(),
    breadthCm: z.number().int().min(1).max(300).optional(),
    heightCm: z.number().int().min(1).max(300).optional(),
    courierCompanyId: z.number().int().positive().optional(),
  }),
  z.object({ action: z.literal("label"), shipmentId: z.string().min(1).max(100) }),
  z.object({ action: z.literal("manifest"), shipmentId: z.string().min(1).max(100) }),
  z.object({ action: z.literal("sync"), shipmentId: z.string().min(1).max(100) }),
  z.object({ action: z.literal("cancel"), shipmentId: z.string().min(1).max(100), reason: z.string().trim().min(5).max(300) }),
  z.object({ action: z.literal("rebook"), shipmentId: z.string().min(1).max(100) }),
  z.object({
    action: z.literal("ndr"),
    shipmentId: z.string().min(1).max(100),
    ndrAction: z.enum(["re-attempt", "return"]),
    comment: z.string().trim().min(3).max(250),
    phone: z.string().trim().regex(/^(?:\+91[- ]?)?[6-9]\d{9}$/).optional(),
    address1: z.string().trim().min(3).max(200).optional(),
    address2: z.string().trim().max(200).optional(),
  }),
]);

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Owner-only Shiprocket operations for one parcel of an order. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminPermission("shipping:manage");
  if (guard.error) return guard.error;
  const owner = guard.actor;
  if (!isSameOriginRequest(request)) return fail("Cross-origin request rejected.", 403);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid courier request.", 400);
  const input = parsed.data;
  const { id: orderId } = await context.params;

  // The parcel must belong to this order (prevents cross-order tampering).
  const parcel = await db.shipment.findFirst({ where: { id: input.shipmentId, orderId }, select: { id: true } });
  if (!parcel) return fail("Parcel not found for this order.", 404);

  try {
    switch (input.action) {
      case "book": {
        const result = await bookShipment({ ...input, actorId: owner.id });
        return NextResponse.json(result, { status: result.ok ? 200 : 409 });
      }
      case "label": {
        const result = await generateLabel(input.shipmentId, owner.id);
        return NextResponse.json(result, { status: result.ok ? 200 : 409 });
      }
      case "manifest": {
        const result = await generateManifest(input.shipmentId, owner.id);
        return NextResponse.json(result, { status: result.ok ? 200 : 409 });
      }
      case "sync": {
        const result = await syncShipmentTracking(input.shipmentId);
        return NextResponse.json(result, { status: result.ok ? 200 : 409 });
      }
      case "cancel": {
        const result = await cancelBooking(input.shipmentId, owner.id, input.reason);
        return NextResponse.json(result, { status: result.ok ? 200 : 409 });
      }
      case "rebook": {
        const result = await resetCancelledBooking(input.shipmentId, owner.id);
        return NextResponse.json(result, { status: result.ok ? 200 : 409 });
      }
      case "ndr": {
        const result = await submitNdrAction({
          shipmentId: input.shipmentId,
          actorId: owner.id,
          action: input.ndrAction,
          comment: input.comment,
          phone: input.phone,
          address1: input.address1,
          address2: input.address2,
        });
        return NextResponse.json(result, { status: result.ok ? 200 : 409 });
      }
    }
  } catch (error) {
    console.error("Courier operation failed:", error);
    return fail("Courier operation failed unexpectedly. Nothing was marked shipped.", 500);
  }
}
