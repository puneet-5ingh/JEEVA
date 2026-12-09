import { createHash,randomInt } from "node:crypto";
import { NextRequest,NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
export const runtime="nodejs";
const schema=z.object({email:z.string().email().max(254),code:z.string().regex(/^\d{6}$/).optional(),action:z.enum(["send","verify"]).default("verify")});
export async function POST(request:NextRequest){
 const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:"Enter a valid email and six-digit code."},{status:400});
 const email=parsed.data.email.toLowerCase();const user=await db.user.findUnique({where:{email},select:{id:true,emailVerified:true,role:true}});
 if(!user||user.role!=="CUSTOMER")return NextResponse.json({error:"Account not found. Please create an account."},{status:404});
 if(user.emailVerified)return NextResponse.json({ok:true,verified:true});
 if(parsed.data.action==="send"){
  const recent=await db.otpCode.count({where:{identifier:email,purpose:"EMAIL_VERIFY",createdAt:{gte:new Date(Date.now()-60*60*1000)}}});
  const latest=await db.otpCode.findFirst({where:{identifier:email,purpose:"EMAIL_VERIFY"},orderBy:{createdAt:"desc"}});
  if(recent>=5||latest&&Date.now()-latest.createdAt.getTime()<60000)return NextResponse.json({error:"Please wait before requesting another code."},{status:429});
  const code=String(randomInt(100000,1000000));await db.$transaction([
   db.otpCode.create({data:{identifier:email,codeHash:createHash("sha256").update(code).digest("hex"),purpose:"EMAIL_VERIFY",expiresAt:new Date(Date.now()+10*60*1000)}}),
   db.notification.create({data:{audience:"USER",userId:user.id,channel:"EMAIL",type:"CUSTOMER_EMAIL_VERIFICATION",title:"Your JEEVA verification code",body:"Your JEEVA verification code is "+code+". It expires in 10 minutes.",recipient:email,status:"PENDING"}})
  ]);return NextResponse.json({ok:true,message:"A verification code has been sent to your email."});
 }
 const otp=await db.otpCode.findFirst({where:{identifier:email,purpose:"EMAIL_VERIFY",consumedAt:null,expiresAt:{gt:new Date()},attempts:{lt:5}},orderBy:{createdAt:"desc"}});
 if(!otp)return NextResponse.json({error:"The code has expired. Request a new one."},{status:400});
 const hash=createHash("sha256").update(parsed.data.code||"").digest("hex");
 if(hash!==otp.codeHash){await db.otpCode.update({where:{id:otp.id},data:{attempts:{increment:1}}});return NextResponse.json({error:"Incorrect verification code."},{status:400});}
 await db.$transaction([db.otpCode.update({where:{id:otp.id},data:{consumedAt:new Date()}}),db.user.update({where:{id:user.id},data:{emailVerified:new Date()}})]);
 return NextResponse.json({ok:true,verified:true,message:"Email verified. You can now sign in."});
}
