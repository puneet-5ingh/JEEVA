import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { aiOpsErrorResponse, clientIp, requireAiOpsOwner } from "@/lib/ai-ops/api";
import { decideApproval } from "@/lib/ai-ops/approvals";
import { verifyOwnerStepUp } from "@/lib/ai-ops/step-up";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const schema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "CHANGES_REQUESTED"]),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app."),
  note: z.string().trim().max(1000).optional(),
});

/** Owner decides one approval request. Every decision needs a fresh authenticator code. */
export async function POST(request: NextRequest, context: Context) {
  const guard = await requireAiOpsOwner(request);
  if ("response" in guard) return guard.response;
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  const stepUp = await verifyOwnerStepUp(guard.owner.id, parsed.data.code, clientIp(request), "ai-approval-decision");
  if (!stepUp.ok) return NextResponse.json({ error: stepUp.error }, { status: stepUp.status });
  try {
    await decideApproval({ requestId: id, decision: parsed.data.decision, note: parsed.data.note ?? null, ownerId: guard.owner.id });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return aiOpsErrorResponse(error);
  }
}
