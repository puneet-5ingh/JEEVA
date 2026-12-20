import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdminPermission } from "@/lib/admin-guard";
import { INSPECTION_CONDITIONS, INSPECTION_ERRORS, recordReturnInspection } from "@/lib/returns/inspection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  restockQty: z.number().int().min(0).max(999),
  damagedQty: z.number().int().min(0).max(999),
  condition: z.enum(INSPECTION_CONDITIONS),
  note: z.string().trim().max(500).optional(),
});

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

// Records the quality check of a received return. Restock happens only here.
export async function POST(request: NextRequest, context: { params: Promise<{ id: string; returnId: string }> }) {
  const guard = await requireAdminPermission("returns:manage");
  if (guard.error) return guard.error;
  const actor = guard.actor;
  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;
  if (!origin || !appUrl) return fail("Request origin could not be verified.", 403);
  try {
    if (new URL(origin).origin !== new URL(appUrl).origin) return fail("Cross-origin request rejected.", 403);
  } catch { return fail("Invalid request origin.", 403); }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid inspection.", 400);
  const { id, returnId } = await context.params;
  const input = parsed.data;

  try {
    const result = await db.$transaction(
      (tx) => recordReturnInspection(tx, {
        returnId,
        orderId: id,
        restockQty: input.restockQty,
        damagedQty: input.damagedQty,
        condition: input.condition,
        note: input.note || null,
        actorId: actor.id,
        ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
      }),
      { isolationLevel: "Serializable", maxWait: 10000, timeout: 20000 },
    );
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const known = INSPECTION_ERRORS[reason];
    if (!known) {
      const code = (error as { code?: string })?.code;
      if (code === "P2002") return fail(INSPECTION_ERRORS.ALREADY_INSPECTED!.message, 409);
      if (code === "P2034") return fail("Another update was recorded at the same time. Refresh and try again.", 409);
      console.error("Return inspection error:", error);
    }
    return fail(known?.message ?? "Unable to record inspection.", known?.status ?? 500);
  }
}
