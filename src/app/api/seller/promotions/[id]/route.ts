import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { isSameOriginRequest } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ action: z.enum(["pause", "resume", "end"]) });

// Only the owning seller can change their promotion. Each transition is checked in the database query itself.
const transitions = {
  pause: { from: ["ACTIVE"], to: "PAUSED" },
  resume: { from: ["PAUSED"], to: "ACTIVE" },
  end: { from: ["PENDING_APPROVAL", "ACTIVE", "PAUSED"], to: "ENDED" },
} as const;

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid action" }, { status: 400 });

  const rule = transitions[parsed.data.action];
  const result = await db.promotion.updateMany({
    where: { id, sellerId: auth.seller.id, status: { in: [...rule.from] } },
    data: { status: rule.to },
  });
  if (!result.count) return NextResponse.json({ error: "This promotion cannot be changed right now." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
