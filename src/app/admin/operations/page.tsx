import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
export const dynamic="force-dynamic";
const card=(href:string,title:string,value:string,detail:string,action:string)=>({href,title,value,detail,action});
export default async function OperationsOverviewPage(){
 if(!await getOwnerSession())redirect("/admin/login?next=%2Fadmin%2Foperations");
 const [orders,orderGroups,shipGroups,returnGroups,variants,openTickets,failedNotifications,pendingNotifications,activeSuppliers,unmappedProducts,activePickup,pendingPayouts,pendingRefunds]=await Promise.all([
  db.order.count({where:{isDemo:false}}),
  db.order.groupBy({by:["status"],where:{isDemo:false},_count:{_all:true}}),
  db.shipment.groupBy({by:["status"],_count:{_all:true}}),
  db.returnRequest.groupBy({by:["status"],_count:{_all:true}}),
  db.productVariant.findMany({where:{product:{deletedAt:null}},select:{stock:true,lowStockThreshold:true},take:10000}),
  db.supportTicket.count({where:{status:{in:["OPEN","PENDING_CUSTOMER"]}}}),
  db.notification.count({where:{audience:"OWNER",status:"FAILED"}}),
  db.notification.count({where:{audience:"OWNER",status:"PENDING"}}),
  db.seller.count({where:{status:"ACTIVE"}}),
  db.product.count({where:{deletedAt:null,OR:[{sellerId:null},{pickupAddressId:null}]}}),
  db.pickupAddress.count({where:{isActive:true}}),
  db.sellerPayout.count({where:{status:{not:"PAID"}}}),
  db.refund.count({where:{status:"PENDING"}}),
 ]);
 const orderCount=(s:string)=>orderGroups.find(x=>x.status===s)?._count._all??0;
 const shipCount=(s:string)=>shipGroups.find(x=>x.status===s)?._count._all??0;
 const returnCount=(s:string)=>returnGroups.find(x=>x.status===s)?._count._all??0;
 const low=variants.filter(v=>v.stock>0&&v.stock<=v.lowStockThreshold).length,out=variants.filter(v=>v.stock<=0).length,units=variants.reduce((n,v)=>n+v.stock,0);
 const attention=orderCount("PENDING_CONFIRMATION")+returnCount("REQUESTED")+low+out+openTickets+failedNotifications;
 const modules=[
  card("/admin/orders","Orders",String(orders),"Pending confirmation: "+orderCount("PENDING_CONFIRMATION")+" · In fulfilment: "+(["CONFIRMED","PROCESSING","PACKING","SHIPPED","OUT_FOR_DELIVERY"].reduce((n,s)=>n+orderCount(s),0)),"Manage orders"),
  card("/admin/customers","Customers","CRM","Profiles, consent, account access and order history","Open customer CRM"),
  card("/admin/inventory","Inventory",units.toLocaleString("en-IN")+" units","Low stock: "+low+" · Out of stock: "+out,"Manage inventory"),
  card("/admin/shipping","Shipping",String(shipCount("CREATED")+shipCount("PICKED_UP")+shipCount("IN_TRANSIT")+shipCount("OUT_FOR_DELIVERY"))+" active parcels","Created: "+shipCount("CREATED")+" · In transit: "+shipCount("IN_TRANSIT"),"Manage fulfilment"),
  card("/admin/returns","Returns & refunds",String(returnCount("REQUESTED"))+" awaiting review","In transit: "+returnCount("IN_TRANSIT")+" · Received: "+returnCount("RECEIVED"),"Review returns"),
  card("/admin/finance","Finance",String(pendingPayouts)+" unpaid payout records","Pending refund records: "+pendingRefunds+" · Reconcile payments","Open finance"),
  card("/admin/support","Support",String(openTickets)+" open / waiting tickets","Customer conversations and audit history","Open support desk"),
  card("/admin/notifications","Notifications",String(failedNotifications)+" failed · "+pendingNotifications+" pending","Owner notification delivery monitoring","Review notifications"),
  card("/admin/sellers","Suppliers",String(activeSuppliers)+" active suppliers","Supplier profiles, status and settlement policy","Manage suppliers"),
  card("/admin/seller-products","Supplier mapping",String(unmappedProducts)+" products need mapping","Every active product needs a supplier and pickup source","Fix product mapping"),
  card("/admin/shipping/pickup-addresses","Pickup addresses",String(activePickup)+" active addresses","Dispatch origin and supplier pickup contact records","Manage pickup addresses"),
 ];
 return <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8"><AdminPageHeader eyebrow={"JEEVA / Business operations"} title={"Operations command centre"} description={"A single control room for orders, customers, stock, fulfilment, after-sales, finance, support and supplier operations. Metrics are live database counts; no demo order is changed by this overview."} />
 <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${attention ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}><span>{attention ? `${attention} items need owner attention across orders, returns, stock, support and alerts` : "Nothing needs owner attention right now"}</span><span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · operations</span></section>
 <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4"><p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Operations brief · live</p><p className="mt-2 text-sm leading-6 text-[#E7DCCB]">{orders} non-demo orders · {orderCount("PENDING_CONFIRMATION")} awaiting confirmation · {returnCount("REQUESTED")} return requests · {low} low stock · {out} out of stock · {openTickets} open support tickets · {activeSuppliers} active suppliers.</p></section>
 <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><article className="border border-[#B99A68]/30 bg-[#171512] p-5"><p className="text-xs uppercase tracking-wider text-[#B99A68]">Attention queue</p><p className="mt-2 text-3xl text-[#E7C990]">{attention}</p><p className="mt-2 text-xs text-[#A7A198]">Pending orders, returns, stock risks, open support and failed alerts</p></article><article className="border border-[#B99A68]/20 bg-[#111110] p-5"><p className="text-xs uppercase tracking-wider text-[#888]">Non-demo orders</p><p className="mt-2 text-3xl">{orders}</p><p className="mt-2 text-xs text-[#777]">Pending confirmation: {orderCount("PENDING_CONFIRMATION")}</p></article><article className="border border-[#B99A68]/20 bg-[#111110] p-5"><p className="text-xs uppercase tracking-wider text-[#888]">Inventory risk</p><p className="mt-2 text-3xl">{low+out}</p><p className="mt-2 text-xs text-[#777]">Low stock: {low} · Out of stock: {out}</p></article><article className="border border-[#B99A68]/20 bg-[#111110] p-5"><p className="text-xs uppercase tracking-wider text-[#888]">Supplier readiness</p><p className="mt-2 text-3xl">{unmappedProducts}</p><p className="mt-2 text-xs text-[#777]">Products missing supplier or pickup mapping</p></article></section>
<section>
  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
   <div><p className="mb-1 text-[9px] uppercase tracking-[0.2em] text-[#B99A68]">Modules</p><h2 className="font-display text-2xl">Operational workspaces</h2><p className="mt-1 text-xs text-[#777168]">Open a module to review records and take owner actions.</p></div>
   <Link href="/admin" className="text-xs text-[#E7C990] underline">Back to main dashboard</Link>
  </div>
  <div className="overflow-x-auto border border-[#B99A68]/20 bg-[#111110]">
   <table className="w-full min-w-[900px] text-left text-sm">
    <thead>
     <tr className="border-b border-[#B99A68]/20 text-[9px] uppercase tracking-[0.16em] text-[#B99A68]">
      <th className="px-4 py-3 font-normal">Sr. No.</th>
      <th className="px-4 py-3 font-normal">Module</th>
      <th className="px-4 py-3 font-normal">Current value</th>
      <th className="px-4 py-3 font-normal">Detail</th>
      <th className="px-4 py-3 text-right font-normal">Open</th>
     </tr>
    </thead>
    <tbody className="divide-y divide-[#B99A68]/15">
     {modules.map((m, i) => <tr key={m.href} className="align-middle transition hover:bg-[#15130F]">
      <td className="px-4 py-3 tabular-nums text-[#A7A198]">{i + 1}</td>
      <td className="px-4 py-3 font-display text-base text-[#F5F0E7]">{m.title}</td>
      <td className="px-4 py-3 text-[#E7C990]">{m.value}</td>
      <td className="px-4 py-3 text-xs text-[#A7A198]">{m.detail}</td>
      <td className="px-4 py-3 text-right"><Link href={m.href} className="text-xs uppercase tracking-[0.12em] text-[#D9BD8D] underline underline-offset-4 hover:text-white">{m.action}</Link></td>
     </tr>)}
    </tbody>
   </table>
  </div>
</section>
 <section className="border border-[#B99A68]/20 bg-[#111110] p-5"><h2 className="font-display text-xl">Operational guardrails</h2><div className="mt-3 grid gap-3 text-xs leading-5 text-[#A7A198] sm:grid-cols-2"><p>• Shipments require courier and tracking details before dispatch. Delivered requires courier confirmation.</p><p>• Return completion requires an explicit inspection/restock decision; unsellable stock is not automatically returned to inventory.</p><p>• Captured Razorpay and COD_COLLECTED records are the only collected-payment states. Failed and pending records are excluded.</p><p>• Supplier settlement modes and historical order snapshots are preserved. Payouts are never auto-marked paid.</p></div></section>
 </main>;
}