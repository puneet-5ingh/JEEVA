import { NextResponse, type NextRequest } from "next/server";
import { aiOpsErrorResponse, requireAiOpsOwner } from "@/lib/ai-ops/api";
import { createAiTask } from "@/lib/ai-ops/tasks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Owner queues a task for an agent. In Phase 1 nothing runs it yet; it waits for the Phase 2 worker. */
export async function POST(request: NextRequest) {
  const guard = await requireAiOpsOwner(request);
  if ("response" in guard) return guard.response;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: "Input sahi nahi hai." }, { status: 400 });
    const result = await createAiTask({
      agentId: String(body.agentId ?? ""),
      objective: String(body.objective ?? ""),
      instructions: typeof body.instructions === "string" ? body.instructions : "",
      priority: Number(body.priority ?? 2),
      deadline: typeof body.deadline === "string" && body.deadline ? body.deadline : null,
      approvalLevel: body.approvalLevel === "L2" || body.approvalLevel === "L3" ? body.approvalLevel : "L1",
      dedupeKey: typeof body.dedupeKey === "string" && body.dedupeKey.trim() ? body.dedupeKey : null,
    }, `owner:${guard.owner.id}`);
    return NextResponse.json({ id: result.task.id, number: result.task.number, deduped: result.deduped }, { status: result.deduped ? 200 : 201 });
  } catch (error) {
    return aiOpsErrorResponse(error);
  }
}
