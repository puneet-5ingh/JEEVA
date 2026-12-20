import { createHash,randomInt } from "node:crypto";
import { hash } from "bcryptjs";
import { NextRequest,NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { sendOtpOwnerCopy } from "@/lib/customer-verification-email";
export const runtime="nodejs";
const schema=z.object({action:z.enum(["request","reset"]),email:z.string().email().max(254),code:z.string().regex(/^\d{6}$/).optional(),password:z.string().min(8).max(72).optional()});
export async function POST(request:NextRequest){
 const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:"Enter a valid email and required reset details."},{status:400});
 const email=parsed.data.email.toLowerCase();const user=await db.user.findUnique({where:{email},select:{id:true,role:true}});
 if(parsed.data.action==="request"){
  if(user?.role==="CUSTOMER"){
   const recent=await db.otpCode.count({where:{identifier:email,purpose:"PASSWORD_RESET",createdAt:{gte:new Date(Date.now()-60*60*1000)}}});
   const latest=await db.otpCode.findFirst({where:{identifier:email,purpose:"PASSWORD_RESET"},orderBy:{createdAt:"desc"}});
   if(recent<5&&(!latest||Date.now()-latest.createdAt.getTime()>=60000)){
    const code=String(randomInt(100000,1000000));await db.$transaction([
     db.otpCode.create({data:{identifier:email,codeHash:createHash("sha256").update(code).digest("hex"),purpose:"PASSWORD_RESET",expiresAt:new Date(Date.now()+10*60*1000)}}),
     db.notification.create({data:{audience:"USER",userId:user.id,channel:"EMAIL",type:"CUSTOMER_PASSWORD_RESET",title:"Reset your JEEVA password",body:"Your password reset code is "+code+". It expires in 10 minutes. If you did not request this, ignore this email.",recipient:email,status:"PENDING"}})
    ]);
    await sendOtpOwnerCopy({ purpose: "Password reset", email, code });
   }
  }
  return NextResponse.json({ok:true,message:"If a customer account exists, a password reset code will be sent."});
 }
 if(!user||user.role!=="CUSTOMER"||!parsed.data.code||!parsed.data.password)return NextResponse.json({error:"Invalid or expired reset request."},{status:400});
 const otp=await db.otpCode.findFirst({where:{identifier:email,purpose:"PASSWORD_RESET",consumedAt:null,expiresAt:{gt:new Date()},attempts:{lt:5}},orderBy:{createdAt:"desc"}});
 if(!otp)return NextResponse.json({error:"The code has expired. Request a new one."},{status:400});
 if(createHash("sha256").update(parsed.data.code).digest("hex")!==otp.codeHash){await db.otpCode.update({where:{id:otp.id},data:{attempts:{increment:1}}});return NextResponse.json({error:"Incorrect reset code."},{status:400});}
 const passwordHash=await hash(parsed.data.password,12);
 await db.$transaction([
  db.otpCode.update({where:{id:otp.id},data:{consumedAt:new Date()}}),
  db.user.update({where:{id:user.id},data:{passwordHash,failedLoginCount:0,lockedUntil:null}}),
  db.session.deleteMany({where:{userId:user.id}})
 ]);
 return NextResponse.json({ok:true,message:"Password reset successfully. Please sign in again."});
}
