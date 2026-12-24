import { NextResponse, type NextRequest } from "next/server";
import { aiOpsErrorResponse, requireAiOpsOwner } from "@/lib/ai-ops/api";
import { syncAiRegistry } from "@/lib/ai-ops/registry-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Copy the code registry (16 departments, all agents) into the database. Never enables an agent. */
export async function POST(request: NextRequest) {
  const guard = await requireAiOpsOwner(request);
  if ("response" in guard) return guard.response;
  try {
    const result = await syncAiRegistry(`owner:${guard.owner.id}`);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return aiOpsErrorResponse(error);
  }
}
