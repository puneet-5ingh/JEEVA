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
    if (!ids.length || ids.length > 100) return NextResponse.json({ error: "Select between 1 and 100 categories." }, { status: 400 });
    if (input.action !== "ACTIVATE" && input.action !== "DEACTIVATE") return NextResponse.json({ error: "Choose activate or deactivate." }, { status: 400 });
    const isActive = input.action === "ACTIVATE";
    const result = await db.$transaction(async (tx) => {
      const updated = await tx.category.updateMany({ where: { id: { in: ids } }, data: { isActive } });
      let cascaded = 0;
      if (!isActive) {
        const selectedParents = await tx.category.findMany({
          where: { id: { in: ids }, parentId: null },
          select: { id: true },
        });
        if (selectedParents.length) {
          const children = await tx.category.updateMany({
            where: { parentId: { in: selectedParents.map((item) => item.id) }, isActive: true },
            data: { isActive: false },
          });
          cascaded = children.count;
        }
      }
      return { count: updated.count + cascaded };
    });
    return NextResponse.json({ updated: result.count, isActive });
  } catch (error) {
    console.error("Bulk category update failed:", error);
    return NextResponse.json({ error: "Could not update selected categories." }, { status: 500 });
  }
}
