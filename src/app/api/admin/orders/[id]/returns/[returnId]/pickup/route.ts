import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdminPermission } from "@/lib/admin-guard";
import { isSameOriginRequest } from "@/lib/request-origin";
import { cancelReturnPickup, createReturnPickup, syncReturnPickup } from "@/lib/fulfilment/return-pickup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("book"),
    weightGrams: z.number().int().min(1).max(100000).optional(),
    lengthCm: z.number().int().min(1).max(300).optional(),
    breadthCm: z.number().int().min(1).max(300).optional(),
    heightCm: z.number().int().min(1).max(300).optional(),
  }),
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("cancel") }),
]);

/** Owner-only reverse pickup operations for one return of an order. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string; returnId: string }> }) {
  const guard = await requireAdminPermission("returns:manage");
  if (guard.error) return guard.error;
  const owner = guard.actor;
  if (!isSameOriginRequest(request)) return NextResponse.json({ ok: false, error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });

  const { id: orderId, returnId } = await context.params;
  const owned = await db.returnRequest.findFirst({ where: { id: returnId, orderItem: { orderId } }, select: { id: true } });
  if (!owned) return NextResponse.json({ ok: false, error: "Return not found for this order." }, { status: 404 });

  try {
    const input = parsed.data;
    const result =
      input.action === "book"
        ? await createReturnPickup({ returnId, actorId: owner.id, ...input })
        : input.action === "sync"
          ? await syncReturnPickup(returnId, owner.id)
          : await cancelReturnPickup(returnId, owner.id);
    return NextResponse.json(result, { status: result.ok ? 200 : 409 });
  } catch (error) {
    console.error("Reverse pickup operation failed:", error);
    return NextResponse.json({ ok: false, error: "Reverse pickup operation failed unexpectedly." }, { status: 500 });
  }
}
