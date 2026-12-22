import { db } from "@/lib/db";
import { requirePagePermission } from "@/lib/admin-page-guard";
import ShippingOperationsClient from "@/components/admin/ShippingOperationsClient";

export const metadata = { title: "Shipments" };
export const dynamic = "force-dynamic";
export default async function AdminShippingPage() {
  const actor = await requirePagePermission("shipping:manage", "/admin/shipping");
  // Real orders only. Parcels of test orders never reach a courier and would distort the counts.
  const rows = await db.shipment.findMany({
    where: { order: { isDemo: false } },
    include: { order: { select: { id:true,orderNumber:true,email:true,status:true,isDemo:true } }, seller: { select: { name:true,businessName:true } }, pickupAddress: { select: { label:true,city:true,state:true,pincode:true } }, events: { orderBy:{occurredAt:"desc"},take:5,select:{id:true,status:true,note:true,location:true,occurredAt:true} }, items: { include: { orderItem: { select:{titleSnapshot:true,skuSnapshot:true,quantity:true} } } } },
    orderBy:{createdAt:"desc"},take:300,
  });
  const initial=rows.map(s=>({id:s.id,orderId:s.order.id,orderNumber:s.order.orderNumber,email:s.order.email,orderStatus:s.order.status,isDemo:s.order.isDemo,supplier:actor.isOwner?(s.seller?.businessName||s.seller?.name||"Unassigned"):"Restricted",pickup:actor.isOwner?(s.pickupAddress?[s.pickupAddress.label,s.pickupAddress.city,s.pickupAddress.state,s.pickupAddress.pincode].filter(Boolean).join(", "):"Snapshot / unavailable"):(s.pickupAddress?.city||"Restricted"),courier:s.courier,trackingNumber:s.trackingNumber,trackingUrl:s.trackingUrl,status:s.status,bookingState:s.bookingState,eta:s.estimatedDeliveryAt?.toISOString()||null,createdAt:s.createdAt.toISOString(),items:s.items.map(x=>({title:x.orderItem.titleSnapshot,sku:x.orderItem.skuSnapshot,quantity:x.orderItem.quantity})),events:s.events.map(e=>({id:e.id,status:e.status,note:e.note,location:e.location,occurredAt:e.occurredAt.toISOString()}))}));
  return <ShippingOperationsClient initial={initial} />;
}