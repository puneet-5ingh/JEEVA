import { NextResponse, type NextRequest } from "next/server";
import { aiOpsErrorResponse, requireAiOpsOwner } from "@/lib/ai-ops/api";
import { transitionAiTask } from "@/lib/ai-ops/tasks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Owner actions on a task in Phase 1: cancel it, or put an escalated/failed task back in the queue. */
const OWNER_TARGETS = new Set(["CANCELLED", "QUEUED"]);

export async function PATCH(request: NextRequest, context: Context) {
  const guard = await requireAiOpsOwner(request);
  if ("response" in guard) return guard.response;
  const { id } = await context.params;
  try {
    const body = (await request.json().catch(() => null)) as { status?: unknown; note?: unknown } | null;
    const status = typeof body?.status === "string" ? body.status : "";
    if (!OWNER_TARGETS.has(status)) return NextResponse.json({ error: "Owner yahan sirf Cancel ya Re-queue kar sakta hai." }, { status: 400 });
    const note = typeof body?.note === "string" ? body.note.slice(0, 500) : null;
    const result = await transitionAiTask(id, status as "CANCELLED" | "QUEUED", `owner:${guard.owner.id}`, note);
    return NextResponse.json(result);
  } catch (error) {
    return aiOpsErrorResponse(error);
  }
}
