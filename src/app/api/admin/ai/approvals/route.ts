import { NextResponse, type NextRequest } from "next/server";
import { aiOpsErrorResponse, requireAiOpsOwner } from "@/lib/ai-ops/api";
import { createApprovalRequest } from "@/lib/ai-ops/approvals";
import { CEO_ID } from "@/lib/ai-ops/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Phase 1 has no agents running, so the owner can create a harmless TEST request
 * (action system.noop, does nothing) to try the Approval Center and 2FA flow.
 */
export async function POST(request: NextRequest) {
  const guard = await requireAiOpsOwner(request);
  if ("response" in guard) return guard.response;
  try {
    const created = await createApprovalRequest({
      action: "system.noop",
      payload: { purpose: "Approval Center test", createdAt: new Date().toISOString() },
      reason: "Owner ne Approval Center aur 2FA flow test karne ke liye test request banayi.",
      risk: "Koi risk nahi: ye action kuch nahi karta.",
      expectedOutcome: "Approve, reject ya changes maangne ka flow chal kar dikhe.",
      financialImpactInr: 0,
      requestedByAgentId: CEO_ID,
      departmentId: "executive",
    }, `owner:${guard.owner.id}`);
    return NextResponse.json({ id: created.id }, { status: 201 });
  } catch (error) {
    return aiOpsErrorResponse(error);
  }
}
