import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { isSameOriginRequest } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("remove") }),
  z.object({ action: z.literal("role"), role: z.enum(["MANAGER", "STAFF", "VIEWER"]) }),
]);

// Only this seller's own team rows can be changed.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const data =
    parsed.data.action === "remove"
      ? { status: "REMOVED" as const, removedAt: new Date() }
      : { role: parsed.data.role };
  const result = await db.teamMember.updateMany({
    where: { id, sellerId: auth.seller.id, status: { not: "REMOVED" } },
    data,
  });
  if (!result.count) return NextResponse.json({ error: "Team member not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
