import { createHash,randomInt } from "node:crypto";
import { hash } from "bcryptjs";
import { NextRequest,NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { sendCustomerVerificationEmail, sendOtpOwnerCopy } from "@/lib/customer-verification-email";
export const runtime="nodejs";
const schema=z.object({name:z.string().trim().min(2).max(80),email:z.string().trim().email().max(254),phone:z.string().trim().regex(/^[6-9][0-9]{9}$/).optional().or(z.literal("")),password:z.string().min(8).max(72)});
export async function POST(request:NextRequest){
 try{
  const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:"Enter a valid name, email, optional 10-digit mobile number and password (minimum 8 characters)."},{status:400});
  const {name,email,phone,password}=parsed.data;const normalizedEmail=email.toLowerCase();
  if(await db.user.findFirst({where:{OR:[{email:normalizedEmail},...(phone?[{phone}]:[])]},select:{id:true}}))return NextResponse.json({error:"An account with this email or phone already exists. Please sign in or verify your email."},{status:409});
  const passwordHash=await hash(password,12);const code=String(randomInt(100000,1000000));const codeHash=createHash("sha256").update(code).digest("hex");
  // Deliver first. Never tell the customer an OTP was sent unless Resend accepted it.
  const delivery = await sendCustomerVerificationEmail(normalizedEmail, code);
  await sendOtpOwnerCopy({ purpose: "Signup email verification", email: normalizedEmail, code });
  await db.$transaction(async tx=>{
   const user=await tx.user.create({data:{name,email:normalizedEmail,phone:phone||null,passwordHash,role:"CUSTOMER"},select:{id:true}});
   await tx.otpCode.create({data:{identifier:normalizedEmail,codeHash,purpose:"EMAIL_VERIFY",expiresAt:new Date(Date.now()+10*60*1000)}});
   await tx.notification.create({data:{audience:"USER",channel:"EMAIL",type:"CUSTOMER_EMAIL_VERIFICATION",title:"Verify your JEEVA email",body:"Verification email accepted by provider. Provider message ID: "+delivery.providerMessageId,recipient:normalizedEmail,status:"SENT",sentAt:new Date(),userId:user.id}});
  });
  return NextResponse.json({success:true,verificationRequired:true,email:normalizedEmail,message:"Verification email sent. Check your inbox and spam folder."});
 }catch(error){
  const message=error instanceof Error?error.message:"Unable to create your account right now.";
  console.error("Customer registration failed:",message);
  const deliveryFailure=message.includes("Email delivery is not configured")||message.includes("Email provider");
  return NextResponse.json({error:message},{status:deliveryFailure?503:500});
 }
}
