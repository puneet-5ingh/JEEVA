import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";

export const dynamic = "force-dynamic";
const SETTING_KEY = "store.announcement";
const DEFAULT_MESSAGES = ["Free shipping across India on orders above ₹2,999", "Discover the latest arrivals at JEEVA", "Thoughtfully curated. Made to be yours."];

function parseValue(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { enabled: true, messages: DEFAULT_MESSAGES };
  const data = value as { enabled?: unknown; messages?: unknown };
  const messages = Array.isArray(data.messages) ? data.messages.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean).slice(0, 5) : DEFAULT_MESSAGES;
  return { enabled: data.enabled !== false, messages };
}

export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const setting = await db.siteSetting.findUnique({ where: { key: SETTING_KEY } });
  return NextResponse.json(parseValue(setting?.value));
}

export async function PUT(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid announcement settings." }, { status: 400 });
  const data = body as { enabled?: unknown; messages?: unknown };
  if (typeof data.enabled !== "boolean" || !Array.isArray(data.messages)) return NextResponse.json({ error: "Provide an enabled flag and announcement messages." }, { status: 400 });
  if (data.messages.length > 5 || data.messages.some((item) => typeof item !== "string")) return NextResponse.json({ error: "Add up to 5 text announcements." }, { status: 400 });
  const messages = data.messages.map((item: string) => item.trim()).filter(Boolean);
  if (messages.some((message) => message.length > 140)) return NextResponse.json({ error: "Each announcement must be 140 characters or fewer." }, { status: 400 });
  if (data.enabled && messages.length === 0) return NextResponse.json({ error: "Add at least one message or turn the announcement bar off." }, { status: 400 });
  const value = { enabled: data.enabled, messages };
  await db.siteSetting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });
  return NextResponse.json({ success: true, ...value });
}
