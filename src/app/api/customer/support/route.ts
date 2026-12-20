import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { sellerForOrder } from "@/lib/seller-support";
export const runtime = "nodejs";
const createSchema = z.object({ subject:z.string().trim().min(4).max(120), orderRef:z.string().trim().max(40).optional(), message:z.string().trim().min(10).max(3000) });
const replySchema = z.object({ ticketId:z.string().min(1), message:z.string().trim().min(2).max(3000) });
export async function GET() {
 const customer=await getCustomerSession();
 if(!customer) return NextResponse.json({error:"Sign in to view support tickets."},{status:401});
 const tickets=await db.supportTicket.findMany({where:{userId:customer.id},orderBy:{updatedAt:"desc"},take:30,include:{messages:{orderBy:{createdAt:"asc"},take:50,select:{id:true,body:true,fromStaff:true,createdAt:true}}}});
 return NextResponse.json({tickets},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:NextRequest) {if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
 const customer=await getCustomerSession();
 if(!customer) return NextResponse.json({error:"Sign in to create a support ticket."},{status:401});
 const body=await request.json().catch(()=>null);
 const reply=replySchema.safeParse(body);
 if(reply.success){
  const ticket=await db.supportTicket.findFirst({where:{id:reply.data.ticketId,userId:customer.id},select:{id:true,status:true}});
  if(!ticket) return NextResponse.json({error:"Support ticket not found."},{status:404});
  if(ticket.status==="CLOSED"||ticket.status==="RESOLVED") return NextResponse.json({error:"This ticket is closed. Create a new ticket if you need more help."},{status:409});
  const result=await db.$transaction(async tx=>{
   const message=await tx.supportMessage.create({data:{ticketId:ticket.id,body:reply.data.message,fromStaff:false}});
   await tx.supportTicket.update({where:{id:ticket.id},data:{status:"OPEN"}});
   await tx.notification.create({data:{audience:"OWNER",channel:"IN_APP",type:"CUSTOMER_SUPPORT_REPLY",title:"Customer replied to support ticket",body:customer.email+" replied: "+reply.data.message.slice(0,180),data:{ticketId:ticket.id,customerId:customer.id}}});
   return message;
  });
  return NextResponse.json({ok:true,message:result},{status:201});
 }
 const parsed=createSchema.safeParse(body);
 if(!parsed.success) return NextResponse.json({error:"Enter a subject and message (at least 10 characters)."}, {status:400});
 try {
  const linkedSellerId=await sellerForOrder(parsed.data.orderRef,customer.id);
  const ticket=await db.$transaction(async tx=>{
   const created=await tx.supportTicket.create({data:{userId:customer.id,email:customer.email,subject:parsed.data.subject,orderRef:parsed.data.orderRef||null,sellerId:linkedSellerId,messages:{create:{body:parsed.data.message}}},include:{messages:true}});
   await tx.notification.create({data:{audience:"OWNER",channel:"IN_APP",type:"CUSTOMER_SUPPORT_TICKET",title:"New customer support ticket",body:customer.email+" opened ticket: "+parsed.data.subject,data:{ticketId:created.id,customerId:customer.id,orderRef:parsed.data.orderRef||null}}});
   return created;
  });
  return NextResponse.json({ok:true,ticket},{status:201});
 } catch(error){console.error("Support ticket creation failed:",error);return NextResponse.json({error:"Unable to create support ticket."},{status:500});}
}
