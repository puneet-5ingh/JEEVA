import Link from "next/link";
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import SellerApplyForm from "@/components/shop/SellerApplyForm";
import { KYC_DOCUMENT_LABELS } from "@/lib/seller-kyc-constants";
import SellerJourney from "@/components/shop/SellerJourney";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sell on JEEVA" };

function Panel({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-[75vh] bg-ivory px-5 py-16">
      <div className="mx-auto max-w-3xl border border-[#8F887E]/30 bg-white p-6 text-[#1a1a1a] sm:p-10">{children}</div>
    </main>
  );
}

type SellPageProps = { searchParams: Promise<{ edit?: string; submitted?: string }> };

export default async function SellPage({ searchParams }: SellPageProps) {
  const params = await searchParams;
  const customer = await getCustomerSession();

  if (!customer) {
    return (
      <Panel>
        <p className="text-[10px] uppercase tracking-[0.25em] text-[#737067]">Sell on JEEVA</p>
        <h1 className="mt-3 font-display text-3xl">Become a JEEVA seller</h1>
        <p className="mt-4 text-sm leading-6 text-neutral-700">
          Sign in or create a customer account first. Then apply with your business, GST, PAN, pickup address and bank details.
          Our team reviews every application before any product goes live.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/account/login" className="bg-[#8F887E] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#737067]">
            Sign in or create account
          </Link>
        </div>
        <p className="mt-6 text-xs text-neutral-500">After signing in, come back to this page to apply.</p>
      </Panel>
    );
  }

  const [seller, latest] = await Promise.all([
    db.seller.findUnique({ where: { userId: customer.id }, select: { status: true, businessName: true } }),
    db.sellerApplication.findFirst({
      where: { userId: customer.id },
      orderBy: { createdAt: "desc" },
      select: { status: true, businessName: true, createdAt: true, adminNote: true },
    }),
  ]);

  const pending = await db.sellerApplication.findFirst({
    where: { userId: customer.id, status: { in: ["PENDING", "MORE_INFO"] } },
    orderBy: { createdAt: "desc" },
    select: {
      businessName: true, contactName: true, phone: true, email: true, gstin: true, pan: true,
      addressLine1: true, city: true, state: true, pincode: true, bankAccountHolder: true, bankAccountLast4: true,
      bankIfsc: true, documents: true, createdAt: true, status: true, requestedDocs: true, adminNote: true,
    },
  });
  const existing = pending
    ? {
        values: {
          businessName: pending.businessName, contactName: pending.contactName, phone: pending.phone, email: pending.email,
          gstin: pending.gstin ?? "", pan: pending.pan, addressLine1: pending.addressLine1, city: pending.city, state: pending.state,
          pincode: pending.pincode, bankAccountHolder: pending.bankAccountHolder, bankIfsc: pending.bankIfsc,
        },
        savedDocs: Object.fromEntries(
          Object.entries((pending.documents ?? {}) as Record<string, { storedAs?: string; name?: string }>)
            .filter(([, doc]) => Boolean(doc?.storedAs))
            .map(([key, doc]) => [key, { name: doc.name ?? key }]),
        ),
        requestedDocs: pending.status === "MORE_INFO" ? pending.requestedDocs : [],
      }
    : undefined;

  if (seller?.status === "ACTIVE") {
    const sellerProducts = await db.product.groupBy({
      by: ["status"],
      where: { seller: { userId: customer.id }, deletedAt: null, status: { in: ["ACTIVE", "PENDING_APPROVAL"] } },
      _count: { _all: true },
    });
    const live = sellerProducts.some((row) => row.status === "ACTIVE");
    const inReview = sellerProducts.some((row) => row.status === "PENDING_APPROVAL");
    const sellerStage = live ? "live" : inReview ? "products-review" : "approved";
    return (
      <Panel>
        <p className="text-[10px] uppercase tracking-[0.25em] text-[#737067]">Seller account</p>
        <h1 className="mt-3 font-display text-3xl">You are an approved seller</h1>
        <SellerJourney stage={sellerStage} />
        <p className="mt-4 text-sm leading-6 text-neutral-700">
          {seller.businessName ? `${seller.businessName} is approved. ` : ""}Manage your products, orders, dispatch, offers and payouts from your seller panel.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/seller" className="bg-[#8F887E] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#737067]">Open seller panel</Link>
          <Link href="/seller/products" className="border border-[#8F887E] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#737067] transition hover:bg-[#8F887E]/10">Add a product</Link>
          <Link href="/seller/orders" className="border border-neutral-300 px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-700 transition hover:border-neutral-500">Orders</Link>
        </div>
      </Panel>
    );
  }

  const needsDocs = pending?.status === "MORE_INFO";
  const editing = Boolean(pending) && params.edit === "1";
  const requestedLabels = needsDocs
    ? pending.requestedDocs.map((key) => KYC_DOCUMENT_LABELS[key as keyof typeof KYC_DOCUMENT_LABELS] ?? key)
    : [];

  // Submitted application: show the saved details and an Edit button. The form opens only in edit mode.
  if (pending && !editing) {
    const docs = (pending.documents ?? {}) as Record<string, { storedAs?: string; name?: string }>;
    const detailRows: [string, string][] = [
      ["Business name", pending.businessName],
      ["Contact person", pending.contactName],
      ["Mobile", pending.phone],
      ["Business email", pending.email],
      ["GSTIN", pending.gstin || "Not registered"],
      ["PAN", pending.pan],
      ["Pickup address", [pending.addressLine1, pending.city, pending.state, pending.pincode].filter(Boolean).join(", ")],
      ["Account holder", pending.bankAccountHolder],
      ["IFSC", pending.bankIfsc],
      ["Account number", `ending ${pending.bankAccountLast4}`],
    ];
    return (
      <Panel>
        <p className="text-[10px] uppercase tracking-[0.25em] text-[#737067]">Application received</p>
        <h1 className="mt-3 font-display text-3xl">{needsDocs ? "More documents required" : "Under review"}</h1>
        <SellerJourney stage={needsDocs ? "docs" : "review"} />
        {needsDocs && (
          <div className="mt-6 border border-[#D4AF72]/60 bg-[#FBF6EA] p-5 text-sm leading-6 text-neutral-800">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9A7B46]">Action needed from you</p>
            {requestedLabels.length > 0 && (
              <ul className="mt-2 list-disc pl-5">
                {requestedLabels.map((label) => <li key={label}>Upload a new {label}</li>)}
              </ul>
            )}
            {pending.adminNote && <p className="mt-2">{pending.adminNote}</p>}
            <Link href="/sell?edit=1" className="mt-4 inline-block bg-onyx px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-ivory transition hover:bg-[#1a1a1a]">
              Upload documents
            </Link>
          </div>
        )}
        {params.submitted === "1" && (
          <p className="mt-4 border border-ok/40 bg-ok-soft p-4 text-sm text-ok">
            Your application is submitted. We will email you after review. You can still edit it until a decision is made.
          </p>
        )}
        <p className="mt-4 text-sm leading-6 text-neutral-700">
          Application for {pending.businessName}, received {pending.createdAt.toLocaleDateString("en-IN", { dateStyle: "medium" })}.
        </p>
        {!needsDocs && latest?.adminNote && (
          <p className="mt-4 border border-[#8F887E]/40 bg-[#F8F6F1] p-4 text-sm leading-6 text-neutral-800">
            Action needed: {latest.adminNote}
          </p>
        )}
        <dl className="mt-6 divide-y divide-neutral-200 text-sm">
          {detailRows.map(([label, value]) => (
            <div key={label} className="grid gap-1 py-2 sm:grid-cols-[180px_1fr]">
              <dt className="text-neutral-500">{label}</dt>
              <dd className="break-words font-medium">{value || "—"}</dd>
            </div>
          ))}
        </dl>
        <h2 className="mt-8 font-display text-xl">Documents</h2>
        <ul className="mt-3 divide-y divide-neutral-200 text-sm">
          {Object.entries(KYC_DOCUMENT_LABELS).map(([key, label]) => {
            const doc = docs[key];
            return (
              <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-neutral-500">{label}</span>
                {doc?.storedAs ? (
                  <a href={`/api/seller/apply/documents/${key}`} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4">
                    View {doc.name ?? "document"}
                  </a>
                ) : (
                  <span className="text-neutral-500">Not uploaded</span>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-8">
          <Link href="/sell?edit=1" className="inline-block bg-[#8F887E] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#737067]">
            {needsDocs ? "Upload documents" : "Edit application"}
          </Link>
        </div>
      </Panel>
    );
  }

  return (
    <main className="min-h-[75vh] bg-ivory px-5 py-16">
      <div className="mx-auto max-w-3xl">
        <p className="text-[10px] uppercase tracking-[0.25em] text-[#737067]">Sell on JEEVA</p>
        <h1 className="mt-3 font-display text-3xl text-[#1a1a1a]">{editing ? (needsDocs ? "Upload the requested documents" : "Edit application") : "Seller application"}</h1>
        {!editing && <SellerJourney stage="apply" />}
        {editing && needsDocs && requestedLabels.length > 0 && (
          <p className="mt-4 border border-[#D4AF72]/60 bg-[#FBF6EA] p-4 text-sm text-neutral-800">
            Please attach a new {requestedLabels.join(", ")} below, then submit. Your application goes back to our team for review.
          </p>
        )}
        {editing && (
          <Link href="/sell" className="mt-3 inline-block text-sm text-[#737067] underline underline-offset-4">Back to application</Link>
        )}
        {!editing && latest?.status === "REJECTED" && (
          <p className="mt-4 border border-alert/40 bg-alert-soft p-4 text-sm text-alert">
            Your previous application was not approved.{latest.adminNote ? ` Reason: ${latest.adminNote}` : ""} You can apply again with corrected details.
          </p>
        )}
        <p className="mt-3 text-sm leading-6 text-neutral-700">
          Your bank details and documents are encrypted and used only for payouts and verification. Pickup address is where our courier collects your orders.
        </p>
        <div className="mt-8">
          <SellerApplyForm defaults={{ email: customer.email, contactName: customer.name ?? "", phone: customer.phone ?? "" }} existing={editing ? existing : undefined} />
        </div>
      </div>
    </main>
  );
}
