import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { loadKycFile } from "@/lib/seller-kyc-storage";
import { KYC_DOCUMENT_KEYS } from "@/lib/seller-kyc-constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; key: string }> };

/** Owner-only, audited document view. Documents are decrypted on the fly and never cached. */
export async function GET(_request: NextRequest, context: RouteContext) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Owner sign-in required." }, { status: 401 });

  const { id, key } = await context.params;
  if (!(KYC_DOCUMENT_KEYS as readonly string[]).includes(key)) {
    return NextResponse.json({ success: false, error: "Unknown document." }, { status: 404 });
  }

  const application = await db.sellerApplication.findUnique({ where: { id }, select: { documents: true } });
  const doc = (application?.documents as Record<string, { storedAs?: string; mime?: string; name?: string }> | null)?.[key];
  if (!doc?.storedAs || !doc.mime) return NextResponse.json({ success: false, error: "Document not uploaded." }, { status: 404 });

  try {
    const buffer = await loadKycFile(doc.storedAs);
    await db.auditLog.create({
      data: { actorId: owner.id, action: "SELLER_KYC_DOCUMENT_VIEWED", entity: "SellerApplication", entityId: id, after: { key } },
    });
    const safeName = (doc.name ?? key).replace(/[^\w.\- ]/g, "_");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": doc.mime,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: "Could not open this document." }, { status: 500 });
  }
}
