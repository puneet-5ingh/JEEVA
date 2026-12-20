import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { publicProductWhere } from "@/lib/catalog";

export const dynamic = "force-dynamic";

const askSchema = z.object({ question: z.string().trim().min(5).max(500) });
const HOUR_LIMIT = 5;

// Public: only answered questions are shown. Hidden and unanswered questions never leave the server.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await db.product.findFirst({ where: { id, ...publicProductWhere }, select: { id: true } });
  if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  const questions = await db.customerQuestion.findMany({
    where: { productId: id, status: "ANSWERED" },
    orderBy: { answeredAt: "desc" },
    take: 20,
    select: { id: true, question: true, answer: true, askerName: true, answeredAt: true },
  });
  return NextResponse.json({ questions }, { headers: { "Cache-Control": "no-store" } });
}

// Signed-in customers only. The question goes to the seller of this product, not to other sellers.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in to ask a question." }, { status: 401 });
  const { id } = await params;
  const parsed = askSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write a question of 5 to 500 characters." }, { status: 400 });

  const product = await db.product.findFirst({ where: { id, ...publicProductWhere }, select: { id: true, title: true, sellerId: true } });
  if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });

  const recent = await db.customerQuestion.count({ where: { userId: customer.id, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } });
  if (recent >= HOUR_LIMIT) return NextResponse.json({ error: "You have asked several questions recently. Please try again later." }, { status: 429 });

  const askerName = (customer.name ?? "").trim().split(/\s+/)[0] || "Customer";
  await db.$transaction(async (tx) => {
    const created = await tx.customerQuestion.create({
      data: { productId: product.id, sellerId: product.sellerId ?? null, userId: customer.id, askerName, question: parsed.data.question, status: "OPEN" },
      select: { id: true },
    });
    if (product.sellerId) {
      await tx.notification.create({
        data: {
          audience: "SELLER",
          channel: "IN_APP",
          type: "SELLER_PRODUCT_QUESTION",
          title: "New customer question",
          body: `${askerName} asked about ${product.title}: ${parsed.data.question.slice(0, 160)}`,
          data: { sellerId: product.sellerId, questionId: created.id, productId: product.id },
          dedupeKey: `seller-question-${created.id}`,
        },
      });
    }
  });
  return NextResponse.json({ ok: true, message: "Your question was sent to the seller." }, { status: 201 });
}
