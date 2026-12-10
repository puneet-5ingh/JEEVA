import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import OwnerLoginClient from "@/components/admin/OwnerLoginClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Super Admin Sign In | JEEVA",
  robots: { index: false, follow: false },
};

export default async function OwnerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const requested = params.next;

  const returnTo =
    typeof requested === "string" &&
    requested.startsWith("/admin/") &&
    !requested.startsWith("//") &&
    !requested.startsWith("/admin/login")
      ? requested
      : "/admin";

  const owner = await getOwnerSession();

  if (owner) redirect(returnTo);

  return <OwnerLoginClient returnTo={returnTo} />;
}