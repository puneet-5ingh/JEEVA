import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { rateLimit } from "@/lib/rate-limit";
import { REPORT_REASONS } from "@/lib/content-reports";

export const runtime = "nodejs";

const schema = z.object({
  targetType: z.enum(["PRODUCT", "REVIEW"]),
  targetId: z.string().min(1).max(100),
  reason: z.enum(REPORT_REASONS.map((r) => r.value) as [string, ...string[]]),
  details: z.string().trim().max(1000).optional().nullable(),
});

/** A signed-in buyer reports a listing or a review. One report per person per item. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in to report this." }, { status: 401 });
  if (!rateLimit(`report:${customer.id}`, 20, 24 * 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many reports today." }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a reason." }, { status: 400 });
  const { targetType, targetId, reason, details } = parsed.data;

  const exists = targetType === "PRODUCT"
    ? await db.product.count({ where: { id: targetId, deletedAt: null } })
    : await db.review.count({ where: { id: targetId, status: "PUBLISHED" } });
  if (!exists) return NextResponse.json({ error: "Not found." }, { status: 404 });

  try {
    await db.contentReport.create({ data: { targetType, targetId, reason, details: details || null, reporterId: customer.id } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ ok: true, message: "You have already reported this. Our team will look into it." });
    }
    throw error;
  }
  await db.notification.create({ data: { audience: "OWNER", channel: "IN_APP", type: "CONTENT_REPORTED", title: `A ${targetType === "PRODUCT" ? "listing" : "review"} was reported`, body: REPORT_REASONS.find((r) => r.value === reason)?.label ?? reason, status: "SENT", sentAt: new Date(), data: { targetType, targetId } } });
  return NextResponse.json({ ok: true, message: "Thank you. Our team will review this." }, { status: 201 });
}
