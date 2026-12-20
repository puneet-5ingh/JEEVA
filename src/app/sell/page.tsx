import Link from "next/link";
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import SellerApplyForm from "@/components/shop/SellerApplyForm";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sell on JEEVA" };

function Panel({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-[75vh] bg-ivory px-5 py-16">
      <div className="mx-auto max-w-3xl border border-[#B99A68]/30 bg-white p-6 text-[#1a1a1a] sm:p-10">{children}</div>
    </main>
  );
}

export default async function SellPage() {
  const customer = await getCustomerSession();

  if (!customer) {
    return (
      <Panel>
        <p className="text-[10px] uppercase tracking-[0.25em] text-[#8a6d3b]">Sell on JEEVA</p>
        <h1 className="mt-3 font-display text-3xl">Become a JEEVA seller</h1>
        <p className="mt-4 text-sm leading-6 text-neutral-700">
          Sign in or create a customer account first. Then apply with your business, GST, PAN, pickup address and bank details.
          Our team reviews every application before any product goes live.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/account/login" className="bg-[#B99A68] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#8a6d3b]">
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

  if (seller?.status === "ACTIVE") {
    return (
      <Panel>
        <p className="text-[10px] uppercase tracking-[0.25em] text-[#8a6d3b]">Seller account</p>
        <h1 className="mt-3 font-display text-3xl">You are an approved seller</h1>
        <p className="mt-4 text-sm leading-6 text-neutral-700">
          {seller.businessName ? `${seller.businessName} is approved. ` : ""}The seller portal for adding products is coming next.
          Our team will contact you on the email you registered with.
        </p>
      </Panel>
    );
  }

  if (latest?.status === "PENDING") {
    return (
      <Panel>
        <p className="text-[10px] uppercase tracking-[0.25em] text-[#8a6d3b]">Application received</p>
        <h1 className="mt-3 font-display text-3xl">Under review</h1>
        <p className="mt-4 text-sm leading-6 text-neutral-700">
          Your application for {latest.businessName} was received on{" "}
          {latest.createdAt.toLocaleDateString("en-IN", { dateStyle: "medium" })}. We will email you once it is reviewed.
        </p>
        {latest.adminNote && (
          <p className="mt-4 border border-[#B99A68]/40 bg-[#fbf7ef] p-4 text-sm leading-6 text-neutral-800">
            Action needed: {latest.adminNote}
          </p>
        )}
      </Panel>
    );
  }

  return (
    <main className="min-h-[75vh] bg-ivory px-5 py-16">
      <div className="mx-auto max-w-3xl">
        <p className="text-[10px] uppercase tracking-[0.25em] text-[#8a6d3b]">Sell on JEEVA</p>
        <h1 className="mt-3 font-display text-3xl text-[#1a1a1a]">Seller application</h1>
        {latest?.status === "REJECTED" && (
          <p className="mt-4 border border-red-300 bg-red-50 p-4 text-sm text-red-800">
            Your previous application was not approved.{latest.adminNote ? ` Reason: ${latest.adminNote}` : ""} You can apply again with corrected details.
          </p>
        )}
        <p className="mt-3 text-sm leading-6 text-neutral-700">
          Your bank details and documents are encrypted and used only for payouts and verification. Pickup address is where our courier collects your orders.
        </p>
        <div className="mt-8">
          <SellerApplyForm defaults={{ email: customer.email, contactName: customer.name ?? "", phone: customer.phone ?? "" }} />
        </div>
      </div>
    </main>
  );
}
