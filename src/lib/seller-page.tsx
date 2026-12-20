import React from "react";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/customer-auth";
import { db } from "@/lib/db";

export const panel = "border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:border-[#B99A68]/40";
export const card = "border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512] hover:shadow-[0_18px_40px_-20px_rgba(231,201,144,0.55)]";
export const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
export const dayLabel = (date: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" }).format(date);
export const label = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

// Every seller page resolves the seller from the signed-in customer on the server. Browser IDs are never trusted.
export async function resolveSellerPage(nextPath: string) {
  const customer = await getCustomerSession();
  if (!customer) redirect(`/account/login?next=${encodeURIComponent(nextPath)}`);
  const seller = await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, status: true, businessName: true, name: true } });
  if (!seller || seller.status !== "ACTIVE") return null;
  return seller;
}

export function PageHeader({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Seller portal</p>
        <h1 className="mt-2 font-display text-4xl text-[#F5F0E7]">{title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#A7A198]">{description}</p>
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        {children}
        <span className="inline-flex shrink-0 items-center gap-2 border border-emerald-400/50 bg-emerald-400/10 px-4 py-2 text-[10px] uppercase tracking-[0.22em] text-emerald-300">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
          Approved seller
        </span>
      </div>
    </div>
  );
}

export function NotLinked() {
  return <main className="mx-auto max-w-2xl px-5 py-20 text-[#F5F0E7]"><h1 className="font-display text-3xl">This account is not linked to an active seller profile</h1></main>;
}
