import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { KYC_DOCUMENT_KEYS, KYC_DOCUMENT_LABELS } from "@/lib/seller-kyc-constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actionSchema = z.object({
  action: z.enum(["approve", "reject", "request_info"]),
  note: z.string().trim().max(1000).optional().default(""),
  docs: z.array(z.enum(KYC_DOCUMENT_KEYS)).max(10).optional().default([]),
});

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Approve creates the seller (with its first pickup address copied from the application)
 * and links it to the applicant's customer account. Reject stores the reason for the applicant.
 */
/** Detail for review: possible duplicates across applications and existing suppliers, plus the audit trail. */
export async function GET(_request: NextRequest, context: RouteContext) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Owner sign-in required." }, { status: 401 });

  const { id } = await context.params;
  const application = await db.sellerApplication.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      businessName: true,
      contactName: true,
      email: true,
      phone: true,
      gstin: true,
      pan: true,
      bankIfsc: true,
      documents: true,
      sellerId: true,
    },
  });
  if (!application) return NextResponse.json({ success: false, error: "Application not found." }, { status: 404 });

  const matchers = [
    { pan: application.pan },
    { phone: application.phone },
    { email: application.email },
    ...(application.gstin ? [{ gstin: application.gstin }] : []),
  ];

  const [duplicateApplications, duplicateSellers, history] = await Promise.all([
    db.sellerApplication.findMany({
      where: { id: { not: id }, OR: matchers },
      select: { id: true, businessName: true, status: true, createdAt: true },
      take: 20,
    }),
    db.seller.findMany({
      where: { OR: matchers },
      select: { id: true, name: true, businessName: true, status: true },
      take: 20,
    }),
    db.auditLog.findMany({
      where: { entity: "SellerApplication", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { action: true, createdAt: true, after: true, actor: { select: { email: true } } },
    }),
  ]);

  return NextResponse.json({
    success: true,
    application,
    duplicates: {
      applications: duplicateApplications.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })),
      sellers: duplicateSellers,
    },
    history: history.map((entry) => ({
      action: entry.action,
      createdAt: entry.createdAt.toISOString(),
      actor: entry.actor?.email ?? "system",
      note: (entry.after as { note?: string } | null)?.note ?? null,
    })),
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Owner sign-in required." }, { status: 401 });
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid action." }, { status: 400 });
  }
  const { action, note, docs } = parsed.data;

  if (action === "reject" && !note) {
    return NextResponse.json({ success: false, error: "A rejection reason is required." }, { status: 400 });
  }

  const application = await db.sellerApplication.findUnique({ where: { id } });
  if (!application) return NextResponse.json({ success: false, error: "Application not found." }, { status: 404 });
  if (application.status !== "PENDING") {
    return NextResponse.json({ success: false, error: "Only pending applications can be reviewed." }, { status: 409 });
  }

  const reviewedAt = new Date();
  const reviewedBy = owner.email;

  // More documents required: the applicant is told what to fix and the application waits for them.
  if (action === "request_info") {
    if (!note && docs.length === 0) {
      return NextResponse.json({ success: false, error: "Pick the documents needed or write what to correct." }, { status: 400 });
    }
    const docList = docs.map((key) => KYC_DOCUMENT_LABELS[key]).join(", ");
    const message = [docList ? "Please upload again: " + docList + "." : "", note].filter(Boolean).join(" ");
    await db.$transaction([
      db.sellerApplication.update({
        where: { id },
        data: { status: "MORE_INFO", adminNote: message, requestedDocs: docs, reviewedAt, reviewedBy },
      }),
      db.notification.create({
        data: {
          audience: "USER",
          userId: application.userId,
          channel: "IN_APP",
          type: "SELLER_MORE_INFO",
          title: "More documents needed for your seller application",
          body: message,
          dedupeKey: "seller-more-info-" + id + "-" + reviewedAt.getTime(),
          data: { applicationId: id, docs },
        },
      }),
      db.auditLog.create({
        data: { actorId: owner.id, action: "SELLER_APPLICATION_MORE_INFO", entity: "SellerApplication", entityId: id, after: { note: message, docs } },
      }),
    ]);
    return NextResponse.json({ success: true, status: "MORE_INFO" });
  }

  if (action === "reject") {
    await db.$transaction([
      db.sellerApplication.update({
        where: { id },
        data: { status: "REJECTED", adminNote: note, requestedDocs: [], reviewedAt, reviewedBy },
      }),
      db.auditLog.create({
        data: { actorId: owner.id, action: "SELLER_APPLICATION_REJECTED", entity: "SellerApplication", entityId: id },
      }),
    ]);
    return NextResponse.json({ success: true, status: "REJECTED" });
  }

  // Pickup address must be complete before a seller can be activated.
  const addressProblems: string[] = [];
  if (application.addressLine1.trim().length < 5) addressProblems.push("address line");
  if (!application.city.trim()) addressProblems.push("city");
  if (!application.state.trim()) addressProblems.push("state");
  if (!/^\d{6}$/.test(application.pincode.trim())) addressProblems.push("6-digit pincode");
  if (!application.contactName.trim()) addressProblems.push("contact name");
  if (!application.phone.trim()) addressProblems.push("phone");
  if (addressProblems.length > 0) {
    const reason = "Pickup address incomplete: please correct " + addressProblems.join(", ") + " in your seller application.";
    await db.$transaction([
      db.sellerApplication.update({ where: { id }, data: { adminNote: reason, reviewedAt, reviewedBy } }),
      db.notification.create({
        data: {
          audience: "USER",
          userId: application.userId,
          channel: "IN_APP",
          type: "SELLER_ADDRESS_INCOMPLETE",
          title: "Complete your pickup address",
          body: reason,
          dedupeKey: "seller-address-" + id + "-" + reviewedAt.getTime(),
          data: { applicationId: id },
        },
      }),
      db.auditLog.create({
        data: { actorId: owner.id, action: "SELLER_APPLICATION_ADDRESS_INCOMPLETE", entity: "SellerApplication", entityId: id, after: { missing: addressProblems } },
      }),
    ]);
    return NextResponse.json(
      { success: false, error: "Approval blocked: " + reason + " The applicant has been notified." },
      { status: 422 },
    );
  }

  const alreadySeller = await db.seller.findUnique({ where: { userId: application.userId }, select: { id: true } });
  if (alreadySeller) {
    return NextResponse.json({ success: false, error: "This customer account already has a seller profile." }, { status: 409 });
  }

  const sellerId = await db.$transaction(async (tx) => {
    const seller = await tx.seller.create({
      data: {
        name: application.contactName,
        businessName: application.businessName,
        email: application.email,
        phone: application.phone,
        gstin: application.gstin,
        pan: application.pan,
        bankAccountHolder: application.bankAccountHolder,
        bankAccountNumberEnc: application.bankAccountNumberEnc,
        bankAccountLast4: application.bankAccountLast4,
        bankIfsc: application.bankIfsc,
        userId: application.userId,
        status: "ACTIVE",
        commissionType: "PERCENTAGE",
        // Null means "use the category default" (see SellerCategoryCommission).
        commissionValue: null,
        approvedAt: reviewedAt,
      },
      select: { id: true },
    });

    await tx.pickupAddress.create({
      data: {
        sellerId: seller.id,
        label: "Main pickup",
        contactName: application.contactName,
        phone: application.phone,
        email: application.email,
        line1: application.addressLine1,
        city: application.city,
        state: application.state,
        pincode: application.pincode,
        country: "India",
        isDefault: true,
        isActive: true,
      },
    });

    await tx.sellerApplication.update({
      where: { id },
      data: { status: "APPROVED", adminNote: note || null, requestedDocs: [], reviewedAt, reviewedBy, sellerId: seller.id },
    });

    await tx.auditLog.create({
      data: {
        actorId: owner.id,
        action: "SELLER_APPLICATION_APPROVED",
        entity: "SellerApplication",
        entityId: id,
        after: { sellerId: seller.id },
      },
    });

    return seller.id;
  });

  return NextResponse.json({ success: true, status: "APPROVED", sellerId });
}
