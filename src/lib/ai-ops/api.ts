import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { AiOpsError } from "./errors";

export type OwnerContext = { id: string; email: string; name: string | null };

/** Owner (2FA-verified) + same-origin, or an error response. AI Ops is never opened to staff. */
export async function requireAiOpsOwner(request: NextRequest): Promise<{ owner: OwnerContext } | { response: NextResponse }> {
  const owner = await getOwnerSession();
  if (!owner) return { response: NextResponse.json({ error: "Owner login chahiye." }, { status: 401 }) };
  if (!isSameOriginRequest(request)) return { response: NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 }) };
  return { owner };
}

export function aiOpsErrorResponse(error: unknown): NextResponse {
  if (error instanceof AiOpsError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof ZodError) return NextResponse.json({ error: error.issues[0]?.message ?? "Input sahi nahi hai." }, { status: 400 });
  console.error("[ai-ops]", error);
  return NextResponse.json({ error: "Kuch galat ho gaya. Dobara koshish karo." }, { status: 500 });
}

export function clientIp(request: NextRequest): string | null {
  return request.headers.get("x-real-ip")?.slice(0, 64) ?? null;
}
