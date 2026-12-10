import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

function validOrigin(request: NextRequest) {
  const appUrl = process.env.APP_URL;
  const origin = request.headers.get("origin");
  if (!appUrl || !origin) return false;
  try { return new URL(origin).origin === new URL(appUrl).origin; } catch { return false; }
}

export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (!validOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    const input = body as { ids?: unknown; action?: unknown };
    const ids = Array.isArray(input.ids) ? [...new Set(input.ids.filter((id): id is string => typeof id === "string" && id.length > 0))] : [];
    const action = input.action;
    const status = action === "PUBLISH" ? "ACTIVE" : action === "DRAFT" ? "DRAFT" : action === "ARCHIVE" ? "ARCHIVED" : null;
    if (!ids.length || ids.length > 100) return NextResponse.json({ error: "Select between 1 and 100 products." }, { status: 400 });
    if (!status) return NextResponse.json({ error: "Choose publish, move to draft or archive." }, { status: 400 });

    const result = await db.product.updateMany({
      where: { id: { in: ids }, deletedAt: null },
      data: { status },
    });
    return NextResponse.json({ updated: result.count, status });
  } catch (error) {
    console.error("Bulk product update failed:", error);
    return NextResponse.json({ error: "Could not update selected products." }, { status: 500 });
  }
}
