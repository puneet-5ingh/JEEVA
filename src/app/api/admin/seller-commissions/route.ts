import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ruleSchema = z
  .object({
    categoryId: z.string().min(1).max(64),
    commissionType: z.enum(["PERCENTAGE", "FIXED"]),
    commissionValue: z.coerce.number().min(0).max(100000),
    isActive: z.boolean(),
    remove: z.boolean().optional(),
  })
  .superRefine((row, ctx) => {
    if (row.commissionType === "PERCENTAGE" && row.commissionValue > 100) {
      ctx.addIssue({ code: "custom", message: "Percentage commission cannot exceed 100.", path: ["commissionValue"] });
    }
  });

const bodySchema = z.object({ rules: z.array(ruleSchema).min(1).max(500) });

function unauthorized() {
  return NextResponse.json({ success: false, error: "Owner sign-in required." }, { status: 401 });
}

/** Category-wise default supplier commission. Used when a supplier and product have no commission of their own. */
export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return unauthorized();

  const categories = await db.category.findMany({
    select: {
      id: true,
      name: true,
      isActive: true,
      parent: { select: { name: true } },
      sellerCommission: {
        select: { commissionType: true, commissionValue: true, isActive: true, updatedAt: true, updatedBy: true },
      },
    },
    orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({
    success: true,
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      parentName: category.parent?.name ?? null,
      isActive: category.isActive,
      rule: category.sellerCommission
        ? {
            commissionType: category.sellerCommission.commissionType,
            commissionValue: category.sellerCommission.commissionValue.toString(),
            isActive: category.sellerCommission.isActive,
            updatedAt: category.sellerCommission.updatedAt.toISOString(),
            updatedBy: category.sellerCommission.updatedBy,
          }
        : null,
    })),
  });
}

export async function PUT(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return unauthorized();
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid commission rules." }, { status: 400 });
  }

  const categoryIds = [...new Set(parsed.data.rules.map((rule) => rule.categoryId))];
  if (categoryIds.length !== parsed.data.rules.length) {
    return NextResponse.json({ success: false, error: "Each category can appear only once per save." }, { status: 400 });
  }

  const existing = await db.category.findMany({ where: { id: { in: categoryIds } }, select: { id: true } });
  if (existing.length !== categoryIds.length) {
    return NextResponse.json({ success: false, error: "One or more categories no longer exist. Reload and try again." }, { status: 400 });
  }

  const updatedBy = owner.email;
  await db.$transaction(async (tx) => {
    for (const rule of parsed.data.rules) {
      if (rule.remove) {
        await tx.sellerCategoryCommission.deleteMany({ where: { categoryId: rule.categoryId } });
        continue;
      }
      const data = {
        commissionType: rule.commissionType,
        commissionValue: rule.commissionValue,
        isActive: rule.isActive,
        updatedBy,
      };
      await tx.sellerCategoryCommission.upsert({
        where: { categoryId: rule.categoryId },
        create: { categoryId: rule.categoryId, ...data },
        update: data,
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: owner.id,
        action: "SELLER_CATEGORY_COMMISSION_UPDATED",
        entity: "SellerCategoryCommission",
        entityId: categoryIds.join(","),
        after: { count: parsed.data.rules.length },
      },
    });
  });

  return NextResponse.json({ success: true, saved: parsed.data.rules.length });
}
