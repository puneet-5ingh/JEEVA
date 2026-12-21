import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { loadKycFile } from "@/lib/seller-kyc-storage";
import { KYC_DOCUMENT_KEYS } from "@/lib/seller-kyc-constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The applicant can open the documents they uploaded on their own application. Nobody else can. */
export async function GET(_request: NextRequest, context: { params: Promise<{ key: string }> }) {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ success: false, error: "Sign in first." }, { status: 401 });

  const { key } = await context.params;
  if (!(KYC_DOCUMENT_KEYS as readonly string[]).includes(key)) {
    return NextResponse.json({ success: false, error: "Unknown document." }, { status: 404 });
  }

  const application = await db.sellerApplication.findFirst({
    where: { userId: customer.id },
    orderBy: { createdAt: "desc" },
    select: { documents: true },
  });
  const doc = (application?.documents as Record<string, { storedAs?: string; mime?: string; name?: string }> | null)?.[key];
  if (!doc?.storedAs || !doc.mime) return NextResponse.json({ success: false, error: "Document not uploaded." }, { status: 404 });

  try {
    const buffer = await loadKycFile(doc.storedAs);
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
