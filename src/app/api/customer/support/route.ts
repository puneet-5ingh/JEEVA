import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
export const runtime = "nodejs";
const schema = z.object({ subject: z.string().trim().min(4).max(120), orderRef: z.string().trim().max(40).optional(), message: z.string().trim().min(10).max(3000) });
export async function GET() {
 const customer=await getCustomerSession();
 if(!customer) return NextResponse.json({error:"Sign in to view support tickets."},{status:401});
 const tickets=await db.supportTicket.findMany({where:{userId:customer.id},orderBy:{updatedAt:"desc"},take:30,include:{messages:{orderBy:{createdAt:"asc"},take:20,select:{id:true,body:true,fromStaff:true,createdAt:true}}}});
 return NextResponse.json({tickets},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:NextRequest) {
 const customer=await getCustomerSession();
 if(!customer) return NextResponse.json({error:"Sign in to create a support ticket."},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success) return NextResponse.json({error:"Enter a subject and message (at least 10 characters)."}, {status:400});
 try {
  const ticket=await db.$transaction(async tx=>{
   const created=await tx.supportTicket.create({data:{userId:customer.id,email:customer.email,subject:parsed.data.subject,orderRef:parsed.data.orderRef||null,messages:{create:{body:parsed.data.message}}},include:{messages:true}});
   await tx.notification.create({data:{audience:"OWNER",channel:"IN_APP",type:"CUSTOMER_SUPPORT_TICKET",title:"New customer support ticket",body:customer.email+" opened ticket: "+parsed.data.subject,data:{ticketId:created.id,customerId:customer.id,orderRef:parsed.data.orderRef||null}}});
   return created;
  });
  return NextResponse.json({ok:true,ticket},{status:201});
 } catch(error){console.error("Support ticket creation failed:",error);return NextResponse.json({error:"Unable to create support ticket."},{status:500});}
}
