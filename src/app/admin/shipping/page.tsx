import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import ShippingOperationsClient from "@/components/admin/ShippingOperationsClient";
export const dynamic = "force-dynamic";
export default async function AdminShippingPage() {
  if (!await getOwnerSession()) redirect("/admin/login?next=%2Fadmin%2Fshipping");
  const rows = await db.shipment.findMany({
    include: { order: { select: { id:true,orderNumber:true,email:true,status:true,isDemo:true } }, seller: { select: { name:true,businessName:true } }, pickupAddress: { select: { label:true,city:true,state:true,pincode:true } }, events: { orderBy:{occurredAt:"desc"},take:5,select:{id:true,status:true,note:true,location:true,occurredAt:true} }, items: { include: { orderItem: { select:{titleSnapshot:true,skuSnapshot:true,quantity:true} } } } },
    orderBy:{createdAt:"desc"},take:300,
  });
  const initial=rows.map(s=>({id:s.id,orderId:s.order.id,orderNumber:s.order.orderNumber,email:s.order.email,orderStatus:s.order.status,isDemo:s.order.isDemo,supplier:s.seller?.businessName||s.seller?.name||"Unassigned",pickup:s.pickupAddress?[s.pickupAddress.label,s.pickupAddress.city,s.pickupAddress.state,s.pickupAddress.pincode].filter(Boolean).join(", "):"Snapshot / unavailable",courier:s.courier,trackingNumber:s.trackingNumber,trackingUrl:s.trackingUrl,status:s.status,eta:s.estimatedDeliveryAt?.toISOString()||null,createdAt:s.createdAt.toISOString(),items:s.items.map(x=>({title:x.orderItem.titleSnapshot,sku:x.orderItem.skuSnapshot,quantity:x.orderItem.quantity})),events:s.events.map(e=>({id:e.id,status:e.status,note:e.note,location:e.location,occurredAt:e.occurredAt.toISOString()}))}));
  return <ShippingOperationsClient initial={initial} />;
}