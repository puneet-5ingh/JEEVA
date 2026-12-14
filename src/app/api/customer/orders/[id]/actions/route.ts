import { NextRequest,NextResponse } from "next/server";
import { releaseCouponUse } from "@/lib/coupon-service";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
export const runtime="nodejs";
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("cancel"),reason:z.string().trim().min(5).max(500)}),
 z.object({action:z.literal("return"),orderItemId:z.string().min(1),quantity:z.number().int().min(1).max(20),reason:z.string().trim().min(3).max(120),details:z.string().trim().max(1000).optional()}),
 z.object({action:z.literal("exchange"),orderItemId:z.string().min(1),quantity:z.number().int().min(1).max(20),reason:z.string().trim().min(3).max(120),details:z.string().trim().max(1000).optional()}),
]);
export async function POST(request:NextRequest,context:{params:Promise<{id:string}>}) {if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
 const customer=await getCustomerSession();if(!customer)return NextResponse.json({error:"Sign in required."},{status:401});
 const {id}=await context.params;const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:"Invalid order action details."},{status:400});
 const input=parsed.data;
 try{
  const result=await db.$transaction(async tx=>{
   const order=await tx.order.findFirst({where:{id,userId:customer.id},include:{items:true,payments:true,shipments:{include:{items:{select:{orderItemId:true,quantity:true}}},orderBy:{deliveredAt:"desc"}}}});
   if(!order)throw new Error("ORDER_NOT_FOUND");if(order.isDemo)throw new Error("DEMO_ORDER");
   if(input.action==="cancel"){
    if(!["PENDING_CONFIRMATION","ORDER_PLACED","CONFIRMED","PROCESSING","PACKING"].includes(order.status))throw new Error("CANCEL_WINDOW_CLOSED");
    // Captured money must go through the audited refund workflow; cancellation
    // must not silently cancel a paid order or imply that money was returned.
    if(order.payments.some(payment=>["CAPTURED","PARTIALLY_REFUNDED","COD_COLLECTED"].includes(payment.status)))throw new Error("REFUND_REQUIRED");
    const changed=await tx.order.updateMany({where:{id:order.id,userId:customer.id,status:order.status},data:{status:"CANCELLED",cancelReason:input.reason}});
    if(changed.count!==1)throw new Error("ORDER_CHANGED");
    await releaseCouponUse(tx,order.id);
    const stockWasReserved = order.payments.some((payment) => payment.provider === "COD" || ["CAPTURED", "COD_COLLECTED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status));
    if (stockWasReserved) {
     for(const item of order.items) {
      await tx.productVariant.update({where:{id:item.variantId},data:{stock:{increment:item.quantity}}});
      await tx.inventoryMovement.create({data:{variantId:item.variantId,delta:item.quantity,reason:"ORDER_CANCELLED",orderId:order.id,actorId:customer.id}});
     }
    }
    await tx.orderStatusHistory.create({data:{orderId:order.id,status:"CANCELLED",note:"Customer cancellation request: "+input.reason,actorId:customer.id,source:"customer"}});
    await tx.notification.create({data:{audience:"OWNER",channel:"IN_APP",type:"CUSTOMER_ORDER_CANCELLED",title:"Customer cancelled an order",body:order.orderNumber+" cancellation requested by "+customer.email,data:{orderId:order.id}}});
    return {action:"cancelled"};
   }
   const item=order.items.find(x=>x.id===input.orderItemId);if(!item)throw new Error("ITEM_NOT_FOUND");
   // Return eligibility is parcel/item-specific: customers may return a delivered
   // parcel even while another parcel in the same order is still in transit.
   const itemShipment=order.shipments.find(shipment=>shipment.items.some(link=>link.orderItemId===item.id&&link.quantity>0));
   const legacyDeliveredAt=order.status==="DELIVERED"
    ? order.shipments.find(shipment=>shipment.deliveredAt)?.deliveredAt ?? null
    : null;
   const deliveredAt=itemShipment?.deliveredAt ?? legacyDeliveredAt;
   if(!deliveredAt)throw new Error("DELIVERY_DATE_MISSING");
   const windowDays=Math.max(0,Math.min(30,Number(process.env.CUSTOMER_RETURN_WINDOW_DAYS||7)));
   if(Date.now()-deliveredAt.getTime()>windowDays*86400000)throw new Error("RETURN_WINDOW_CLOSED");
   const existing=await tx.returnRequest.aggregate({where:{orderItemId:item.id,status:{in:["REQUESTED","APPROVED","IN_TRANSIT","RECEIVED","COMPLETED"]}},_sum:{quantity:true}});
   if((existing._sum.quantity||0)+input.quantity>item.quantity)throw new Error("RETURN_QUANTITY_EXCEEDED");
   const requestRow=await tx.returnRequest.create({data:{orderItemId:item.id,userId:customer.id,quantity:input.quantity,reason:(input.action==="exchange"?"EXCHANGE REQUEST: ":"")+input.reason,details:input.details||null}});
   // A return request is an item-level workflow, not a replacement for
   // the order's parcel-fulfilment status. Keep SHIPPED/OUT_FOR_DELIVERY intact
   // while other parcels may still be on their way.
   await tx.orderStatusHistory.create({data:{orderId:order.id,status:order.status,note:(input.action==="exchange"?"Exchange":"Return")+" request submitted for item "+item.titleSnapshot+".",actorId:customer.id,source:"customer"}});
   await tx.notification.create({data:{audience:"OWNER",channel:"IN_APP",type:"CUSTOMER_RETURN_REQUEST",title:"Customer return/exchange request",body:order.orderNumber+" — "+item.titleSnapshot,data:{orderId:order.id,returnRequestId:requestRow.id}}});
   return {action:input.action,requestId:requestRow.id};
  },{isolationLevel:"Serializable",maxWait:10000,timeout:20000});
  return NextResponse.json({ok:true,...result},{status:201});
 }catch(error){
  const code=error instanceof Error?error.message:"";const map:Record<string,{message:string;status:number}>={ORDER_NOT_FOUND:{message:"Order not found.",status:404},DEMO_ORDER:{message:"Demo orders cannot be changed.",status:409},CANCEL_WINDOW_CLOSED:{message:"This order can no longer be cancelled online. Please contact support.",status:409},REFUND_REQUIRED:{message:"This order has a captured payment. Please contact support to complete the refund before cancellation.",status:409},ORDER_CHANGED:{message:"Order changed while processing. Refresh and try again.",status:409},RETURN_ONLY_AFTER_DELIVERY:{message:"Returns and exchanges can be requested after delivery.",status:409},DELIVERY_DATE_MISSING:{message:"Delivery confirmation is not available. Please contact support.",status:409},RETURN_WINDOW_CLOSED:{message:"The return window has expired. Please contact support.",status:409},ITEM_NOT_FOUND:{message:"Order item not found.",status:404},RETURN_QUANTITY_EXCEEDED:{message:"Requested quantity exceeds the quantity available for return.",status:409}};
  const known=map[code];if(!known)console.error("Customer order action failed:",error);return NextResponse.json({error:known?.message||"Unable to process order request."},{status:known?.status||500});
 }
}
