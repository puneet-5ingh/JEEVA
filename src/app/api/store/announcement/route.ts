import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
const DEFAULT_MESSAGES = ["Free shipping across India on orders above ₹2,999", "Discover the latest arrivals at JEEVA", "Thoughtfully curated. Made to be yours."];

export async function GET() {
  try {
    const setting = await db.siteSetting.findUnique({ where: { key: "store.announcement" } });
    const value = setting?.value && typeof setting.value === "object" && !Array.isArray(setting.value) ? setting.value as { enabled?: unknown; messages?: unknown } : null;
    const messages = Array.isArray(value?.messages) ? value.messages.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean).slice(0, 5) : DEFAULT_MESSAGES;
    return NextResponse.json({ enabled: value?.enabled !== false, messages: messages.length ? messages : DEFAULT_MESSAGES }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return NextResponse.json({ enabled: true, messages: DEFAULT_MESSAGES }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  }
}
