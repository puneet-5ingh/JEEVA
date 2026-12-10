import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
export const dynamic="force-dynamic";
const schema=z.object({isActive:z.boolean(),note:z.string().trim().max(300).optional()});
export async function PATCH(request:NextRequest,context:{params:Promise<{id:string}>}){
 const owner=await getOwnerSession();if(!owner)return NextResponse.json({error:"Owner authentication required."},{status:401});
 const origin=request.headers.get("origin"),appUrl=process.env.APP_URL;if(!origin||!appUrl)return NextResponse.json({error:"Request origin could not be verified."},{status:403});
 try{if(new URL(origin).origin!==new URL(appUrl).origin)return NextResponse.json({error:"Cross-origin request rejected."},{status:403})}catch{return NextResponse.json({error:"Invalid request origin."},{status:403})}
 const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Invalid account update."},{status:400});
 const {id}=await context.params;
 try{const result=await db.$transaction(async tx=>{const user=await tx.user.findFirst({where:{id,role:"CUSTOMER"},select:{id:true,email:true,isActive:true}});if(!user)throw new Error("CUSTOMER_NOT_FOUND");if(user.isActive===parsed.data.isActive)return {isActive:user.isActive,changed:false};const changed=await tx.user.updateMany({where:{id,role:"CUSTOMER",isActive:user.isActive},data:{isActive:parsed.data.isActive}});if(changed.count!==1)throw new Error("CUSTOMER_CHANGED");await tx.auditLog.create({data:{actorId:owner.id,action:parsed.data.isActive?"CUSTOMER_ACCOUNT_ENABLED":"CUSTOMER_ACCOUNT_DISABLED",entity:"User",entityId:id,before:{isActive:user.isActive},after:{isActive:parsed.data.isActive,note:parsed.data.note||null},ip:request.headers.get("x-real-ip")?.slice(0,64)??null}});return {isActive:parsed.data.isActive,changed:true}});return NextResponse.json({success:true,...result})}
 catch(error){const reason=error instanceof Error?error.message:"";const known:Record<string,{message:string;status:number}>={CUSTOMER_NOT_FOUND:{message:"Customer account not found.",status:404},CUSTOMER_CHANGED:{message:"Customer account changed. Refresh and retry.",status:409}};const item=known[reason];if(!item)console.error("Customer account update failed:",error);return NextResponse.json({error:item?.message||"Unable to update customer account."},{status:item?.status||500})}
}