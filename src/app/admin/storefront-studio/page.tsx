import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import ClientPage from "./ClientPage";

export const metadata = { title: "Storefront studio" };

export const dynamic = "force-dynamic";

// Server-side owner check: the page content is only sent to a fully signed-in owner.
export default async function Page() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fstorefront-studio");
  return <ClientPage />;
}
