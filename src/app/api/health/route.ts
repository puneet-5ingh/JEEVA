import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { checkSchemaReady } from "@/lib/schema-health";

export const dynamic = "force-dynamic";

/**
 * Deployment health check: database reachable AND all migrations applied.
 * Point your host's health check / uptime monitor here.
 */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    return NextResponse.json({ ok: false, db: "down" }, { status: 503 });
  }
  const schema = await checkSchemaReady();
  return NextResponse.json(
    { ok: schema.ok, db: "up", migrations: schema.ok ? "current" : "pending" },
    { status: schema.ok ? 200 : 503 },
  );
}
