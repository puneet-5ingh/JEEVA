"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ListingIssue } from "@/lib/listing-checks";

export type PendingProduct = {
  id: string;
  title: string;
  price: string;
  sellerCostPrice: string | null;
  createdAt: string;
  seller: string;
  totalStock: number;
  variantCount: number;
  mediaCount: number;
  issues: ListingIssue[];
};

const inr = (value: string | null) => (value ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value)) : "—");

export default function SellerApprovalList({ products }: { products: PendingProduct[] }) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function act(id: string, action: "approve" | "reject") {
    setBusy(id);
    setMessage(null);
    const response = await fetch("/api/admin/seller-approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, note: notes[id] ?? "" }),
    });
    const body = await response.json().catch(() => ({}));
    setBusy(null);
    if (!response.ok) {
      setMessage(body.error ?? "Could not save the decision.");
      return;
    }
    router.refresh();
  }

  if (!products.length) return <p className="text-sm text-[#8A8A8A]">No products are waiting for approval.</p>;

  return (
    <div className="space-y-4">
      {message && <p className="text-xs text-amber-800">{message}</p>}
      {products.map((product, index) => (
        <div key={product.id} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-xl text-[#0A0A0A]"><span className="mr-2 tabular-nums text-xs text-[#8A8A8A]">#{index + 1}</span>{product.title}</p>
              <p className="mt-1 text-xs text-[#5C5C5C]">Seller: {product.seller} · Submitted {new Date(product.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
              <p className="mt-2 text-xs text-[#333333]">Price {inr(product.price)} · Cost {inr(product.sellerCostPrice)} · {product.variantCount} variants · {product.totalStock} units · {product.mediaCount} images</p>
              {product.mediaCount === 0 && <p className="mt-2 text-xs text-amber-800">No images yet. Add images before approving, or approval will go live without photos.</p>}
              {product.issues.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs" aria-label="Automatic listing checks">
                  {product.issues.map((issue) => (
                    <li key={issue.code + issue.message} className={issue.level === "block" ? "text-red-800" : "text-amber-800"}>
                      <span className="mr-2 uppercase tracking-[0.12em]">{issue.level === "block" ? "Blocked" : "Check"}</span>
                      {issue.message}
                    </li>
                  ))}
                </ul>
              )}
              {product.issues.length === 0 && <p className="mt-2 text-xs text-emerald-800">Auto-checks passed.</p>}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input
              value={notes[product.id] ?? ""}
              onChange={(event) => setNotes((current) => ({ ...current, [product.id]: event.target.value }))}
              placeholder="Reason for rejection (required to reject)"
              className="min-w-[260px] flex-1 border border-black/15 bg-[#F5F5F5] px-3 py-2 text-xs text-[#0A0A0A] outline-none focus:border-[#0A0A0A]"
            />
            <button type="button" disabled={busy === product.id} onClick={() => act(product.id, "reject")} className="border border-black/20 px-4 py-2 text-[10px] uppercase tracking-[0.16em] text-[#333333] disabled:opacity-50">Reject</button>
            <button type="button" disabled={busy === product.id} onClick={() => act(product.id, "approve")} className="bg-[#0A0A0A] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-white disabled:opacity-50">{busy === product.id ? "Saving…" : "Approve"}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
