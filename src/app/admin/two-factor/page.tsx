import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getOwnerSession, getPendingOwner } from "@/lib/owner-auth";
import TwoFactorClient from "@/components/admin/TwoFactorClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Two-step verification", robots: { index: false } };

function safeNext(value: string | undefined) {
  return value && value.startsWith("/admin") && !value.startsWith("//") ? value : "/admin";
}

export default async function TwoFactorPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getOwnerSession()) redirect(safeNext(next));
  const pending = await getPendingOwner();
  if (!pending) redirect("/admin/login");
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#EFEFEF] px-5 py-12 text-[#0A0A0A]">
      <div className="w-full max-w-md border border-[#0A0A0A]/25 bg-[#FFFFFF] p-8">
        <p className="mb-6 text-[10px] uppercase tracking-[0.28em] text-[#0A0A0A]">JEEVA owner sign-in</p>
        <TwoFactorClient enrolled={pending.enrolled} email={pending.email} next={safeNext(next)} />
      </div>
    </main>
  );
}
