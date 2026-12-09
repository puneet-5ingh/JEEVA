import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";
const money = (v: unknown) => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(v ?? 0));
export default async function AdminCustomersPage({searchParams}:{searchParams:Promise<{q?:string}>}) {
  if (!await getOwnerSession()) redirect("/admin/login");
  const {q=""}=await searchParams;
  const term=q.trim().slice(0,100);
  const users=await db.user.findMany({
    where:{role:"CUSTOMER",...(term?{OR:[{name:{contains:term,mode:"insensitive"}},{email:{contains:term,mode:"insensitive"}},{phone:{contains:term}}]}:{})},
    orderBy:{createdAt:"desc"},take:100,
    select:{id:true,name:true,email:true,phone:true,isActive:true,consentMarketing:true,createdAt:true,orders:{where:{status:{not:"CANCELLED"}},select:{grandTotal:true,placedAt:true,status:true},orderBy:{placedAt:"desc"},take:100},addresses:{select:{city:true,state:true,isDefault:true},take:10}}
  });
  return <main className="mx-auto max-w-7xl space-y-6 p-5 sm:p-8">
    <header><p className="text-xs uppercase tracking-[.2em] text-[#B99A68]">Customer relationship management</p><h1 className="mt-2 font-display text-4xl">Customers</h1><p className="mt-2 text-sm text-[#A7A198]">Customer profiles, purchase history, consent and account status. Supplier details are never exposed here.</p></header>
    <form className="flex flex-wrap gap-2"><input name="q" defaultValue={term} placeholder="Search name, email or phone" className="min-w-0 flex-1 border border-white/15 bg-[#111] px-4 py-3 text-sm"/><button className="bg-[#C7A46B] px-5 py-3 text-xs font-semibold text-black">Search</button><Link href="/admin/customers" className="border border-white/15 px-4 py-3 text-xs">Clear</Link></form>
    <section className="grid gap-3 sm:grid-cols-3"><div className="border border-white/10 bg-[#111] p-4"><p className="text-xs text-[#A7A198]">Matching customers</p><p className="mt-2 text-2xl">{users.length}</p></div><div className="border border-white/10 bg-[#111] p-4"><p className="text-xs text-[#A7A198]">Marketing opted-in</p><p className="mt-2 text-2xl">{users.filter(x=>x.consentMarketing).length}</p></div><div className="border border-white/10 bg-[#111] p-4"><p className="text-xs text-[#A7A198]">Active accounts</p><p className="mt-2 text-2xl">{users.filter(x=>x.isActive).length}</p></div></section>
    <div className="overflow-x-auto border border-[#B99A68]/20"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-[#171512] text-[10px] uppercase tracking-wider text-[#B99A68]"><tr>{["Customer","Contact","Orders","Lifetime order value*","Last order","Location","Account","Marketing"].map(x=><th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody>{users.map(u=>{const total=u.orders.reduce((a,o)=>a+Number(o.grandTotal),0);const last=u.orders[0];const addr=u.addresses.find(a=>a.isDefault)??u.addresses[0];return <tr key={u.id} className="border-t border-white/10"><td className="px-4 py-4"><p>{u.name||"—"}</p><p className="text-[10px] text-[#777]">{u.id.slice(0,10)}</p></td><td className="px-4 py-4 text-xs text-[#C5BFB5]">{u.email}<br/>{u.phone||"No phone"}</td><td className="px-4 py-4">{u.orders.length}</td><td className="px-4 py-4 tabular-nums">{money(total)}</td><td className="px-4 py-4 text-xs">{last?new Intl.DateTimeFormat("en-IN",{dateStyle:"medium"}).format(last.placedAt):"—"}</td><td className="px-4 py-4 text-xs">{addr?[addr.city,addr.state].filter(Boolean).join(", "):"—"}</td><td className="px-4 py-4">{u.isActive?"Active":"Disabled"}</td><td className="px-4 py-4">{u.consentMarketing?"Opted in":"No consent"}</td></tr>})}{!users.length&&<tr><td colSpan={8} className="p-10 text-center text-[#888]">No customers found.</td></tr>}</tbody></table></div>
    <p className="text-[10px] text-[#777]">*Value is the sum of non-cancelled order totals in the latest 100 orders fetched per customer; it is not a reconciled revenue figure. Showing up to 100 matching customers.</p>
  </main>;
}