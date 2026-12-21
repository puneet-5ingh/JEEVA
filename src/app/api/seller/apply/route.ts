import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { clientKey, escalatingLimit } from "@/lib/rate-limit";
import { encryptSecret, KYC_PATTERNS, lastFour } from "@/lib/seller-kyc";
import {
  KYC_DOCUMENT_KEYS,
  KYC_DOCUMENT_LABELS,
  readUploadedFile,
  saveKycFile,
  type KycDocumentKey,
} from "@/lib/seller-kyc-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const applySchema = z
  .object({
    businessName: z.string().trim().min(2, "Business name is required.").max(160),
    contactName: z.string().trim().min(2, "Contact person name is required.").max(120),
    phone: z.string().trim().regex(KYC_PATTERNS.phone, "Enter a valid 10-digit mobile number."),
    email: z.string().trim().email("Enter a valid business email.").max(180),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .refine((value) => value === "" || KYC_PATTERNS.gstin.test(value), "GSTIN format looks wrong.")
      .transform((value) => value || null),
    pan: z.string().trim().toUpperCase().regex(KYC_PATTERNS.pan, "PAN format looks wrong."),
    addressLine1: z.string().trim().min(5, "Enter the pickup address.").max(200),
    city: z.string().trim().min(2, "City is required.").max(80),
    state: z.string().trim().min(2, "State is required.").max(80),
    pincode: z.string().trim().regex(KYC_PATTERNS.pincode, "Pincode must be 6 digits."),
    bankAccountHolder: z.string().trim().min(2, "Account holder name is required.").max(160),
    bankAccountNumber: z.string().trim().regex(KYC_PATTERNS.accountNumber, "Account number must be 6 to 18 digits."),
    bankAccountNumberConfirm: z.string().trim(),
    bankIfsc: z.string().trim().toUpperCase().regex(KYC_PATTERNS.ifsc, "IFSC format looks wrong."),
    consent: z.string().refine((value) => value === "true", "Please accept the seller terms and data consent."),
  })
  .refine((data) => data.bankAccountNumber === data.bankAccountNumberConfirm, {
    message: "Account numbers do not match.",
    path: ["bankAccountNumberConfirm"],
  });

export async function POST(request: NextRequest) {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ success: false, error: "Sign in to your JEEVA account first." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });

  const limit = escalatingLimit(`seller-apply:${clientKey(request)}`, 5, 60 * 60 * 1000, [60 * 1000, 5 * 60 * 1000, 15 * 60 * 1000, 60 * 60 * 1000]);
  if (!limit.ok) {
    return NextResponse.json({ success: false, error: "Too many applications from this network. Try again later." }, { status: 429 });
  }

  const [existingSeller, activeApplication] = await Promise.all([
    db.seller.findUnique({ where: { userId: customer.id }, select: { id: true } }),
    db.sellerApplication.findFirst({
      where: { userId: customer.id, status: { in: ["PENDING", "APPROVED"] } },
      select: { id: true, status: true, documents: true },
    }),
  ]);
  if (existingSeller || activeApplication?.status === "APPROVED") {
    return NextResponse.json({ success: false, error: "You already have an active seller account." }, { status: 409 });
  }
  // A pending application is edited in place: details can be corrected and documents replaced.
  const pendingApplication = activeApplication?.status === "PENDING" ? activeApplication : null;
  const savedDocs = (pendingApplication?.documents ?? {}) as Record<string, unknown>;

  const form = await request.formData();
  const text = (key: string) => String(form.get(key) ?? "");
  const parsed = applySchema.safeParse({
    businessName: text("businessName"),
    contactName: text("contactName"),
    phone: text("phone"),
    email: text("email"),
    gstin: text("gstin"),
    pan: text("pan"),
    addressLine1: text("addressLine1"),
    city: text("city"),
    state: text("state"),
    pincode: text("pincode"),
    bankAccountHolder: text("bankAccountHolder"),
    bankAccountNumber: text("bankAccountNumber").replace(/\s+/g, ""),
    bankAccountNumberConfirm: text("bankAccountNumberConfirm").replace(/\s+/g, ""),
    bankIfsc: text("bankIfsc"),
    consent: text("consent"),
  });
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Please check the form." }, { status: 400 });
  }
  const data = parsed.data;

  // Documents: PAN, address proof and cancelled cheque are always required; GST certificate when a GSTIN is given.
  const requiredDocs: KycDocumentKey[] = ["panCard", "addressProof", "cancelledCheque"];
  if (data.gstin) requiredDocs.push("gstCertificate");

  // Documents the applicant removed from a pending application (sent as repeated removeDocs fields).
  const removedKeys = form.getAll("removeDocs").map(String).filter((k): k is KycDocumentKey => (KYC_DOCUMENT_KEYS as readonly string[]).includes(k));

  const uploads: { key: KycDocumentKey; value: Awaited<ReturnType<typeof readUploadedFile>> & { ok: true } }[] = [];
  for (const key of KYC_DOCUMENT_KEYS) {
    const entry = form.get(key);
    const provided = entry instanceof File && entry.size > 0;
    if (!provided && removedKeys.includes(key)) {
      if (requiredDocs.includes(key)) return NextResponse.json({ success: false, error: `Upload ${KYC_DOCUMENT_LABELS[key]} again. It was removed.` }, { status: 400 });
      continue;
    }
    if (!provided && (!requiredDocs.includes(key) || savedDocs[key])) continue;
    const result = await readUploadedFile(entry, KYC_DOCUMENT_LABELS[key]);
    if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    uploads.push({ key, value: result });
  }

  const documents: Record<string, unknown> = { ...savedDocs };
  for (const key of removedKeys) delete documents[key];
  for (const upload of uploads) {
    const storedAs = await saveKycFile(upload.value.value.buffer);
    documents[upload.key] = {
      storedAs,
      name: upload.value.value.name,
      mime: upload.value.value.mime,
      size: upload.value.value.size,
      uploadedAt: new Date().toISOString(),
    };
  }

  const fields = {
    businessName: data.businessName,
    contactName: data.contactName,
    phone: data.phone,
    email: data.email,
    gstin: data.gstin,
    pan: data.pan,
    addressLine1: data.addressLine1,
    city: data.city,
    state: data.state,
    pincode: data.pincode,
    bankAccountHolder: data.bankAccountHolder,
    bankAccountNumberEnc: encryptSecret(data.bankAccountNumber),
    bankAccountLast4: lastFour(data.bankAccountNumber),
    bankIfsc: data.bankIfsc,
    documents: documents as Prisma.InputJsonValue,
  };
  const application = pendingApplication
    ? await db.sellerApplication.update({ where: { id: pendingApplication.id }, data: fields, select: { id: true, status: true } })
    : await db.sellerApplication.create({ data: { userId: customer.id, status: "PENDING", ...fields }, select: { id: true, status: true } });

  return NextResponse.json(
    { success: true, id: application.id, status: application.status, updated: Boolean(pendingApplication) },
    { status: pendingApplication ? 200 : 201 },
  );
}
