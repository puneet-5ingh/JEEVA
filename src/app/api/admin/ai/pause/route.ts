import { NextResponse, type NextRequest } from "next/server";
import { aiOpsErrorResponse, requireAiOpsOwner } from "@/lib/ai-ops/api";
import { appendAiAudit } from "@/lib/ai-ops/audit";
import { setAiOpsPaused } from "@/lib/ai-ops/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Pause all": the kill switch the Phase 2 worker checks before every action. */
export async function POST(request: NextRequest) {
  const guard = await requireAiOpsOwner(request);
  if ("response" in guard) return guard.response;
  try {
    const body = (await request.json().catch(() => null)) as { paused?: unknown } | null;
    if (typeof body?.paused !== "boolean") return NextResponse.json({ error: "Send paused as true or false." }, { status: 400 });
    const settings = await setAiOpsPaused(body.paused, `owner:${guard.owner.id}`);
    await appendAiAudit({ actor: `owner:${guard.owner.id}`, event: body.paused ? "ai_ops.paused" : "ai_ops.resumed", entity: "SiteSetting", entityId: "ai_ops" });
    return NextResponse.json(settings);
  } catch (error) {
    return aiOpsErrorResponse(error);
  }
}
