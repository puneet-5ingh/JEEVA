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
      reason: "Owner created a test request to try the Approval Center and 2FA flow.",
      risk: "No risk: this action does nothing.",
      expectedOutcome: "The approve, reject and request-changes flow works end to end.",
      financialImpactInr: 0,
      requestedByAgentId: CEO_ID,
      departmentId: "executive",
    }, `owner:${guard.owner.id}`);
    return NextResponse.json({ id: created.id }, { status: 201 });
  } catch (error) {
    return aiOpsErrorResponse(error);
  }
}
