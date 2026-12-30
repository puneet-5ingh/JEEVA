import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { cached, TTL } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const categories = await cached("navigation", () => db.category.findMany({
      where: { isActive: true, parentId: null },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true, name: true, slug: true,
        children: {
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, slug: true },
        },
      },
    }), { ttl: TTL.navigation, tags: ["navigation", "catalog"] });
    return NextResponse.json(categories, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch {
    return NextResponse.json({ error: "Navigation is temporarily unavailable." }, { status: 503 });
  }
}
