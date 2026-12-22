import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/customer-auth";
import AccountAuthClient from "@/components/account/AccountAuthClient";

export const metadata = { title: "Sign in" };
export const dynamic="force-dynamic";
export default async function AccountLoginPage(){if(await getCustomerSession()) redirect("/account");return <main className="min-h-[75vh] bg-ivory px-5 py-16"><AccountAuthClient/></main>}
