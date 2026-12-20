import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { getFestivalScheduleWindow } from "@/lib/festival-schedule";
import { normalizeFestivalAnimations, validateFestivalDocument, sanitizeFestivalCss } from "@/lib/festival-animation";

export const dynamic = "force-dynamic";
const KEY = "storefront.studio";
async function ownerAllowed(request:NextRequest,mutate=false){
 const owner=await getOwnerSession();
 if(!owner)return NextResponse.json({error:"Unauthorized"},{status:401});
 if(mutate&&!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
 return null;
}
async function readSettings(){
 const row=await db.siteSetting.findUnique({where:{key:KEY}});
 return row?.value&&typeof row.value==="object"&&!Array.isArray(row.value)?row.value as Record<string,unknown>:{};
}
export async function GET(request:NextRequest){
 const denied=await ownerAllowed(request);if(denied)return denied;
 const settings=await readSettings();
 return NextResponse.json({items:normalizeFestivalAnimations(settings.festivalAnimations)},{headers:{"Cache-Control":"no-store, max-age=0"}});
}
export async function POST(request:NextRequest){
 const denied=await ownerAllowed(request,true);if(denied)return denied;
 let body:unknown;try{body=await request.json();}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid preview request."},{status:400});
 const item=body as Record<string,unknown>;
 try{
  const document=validateFestivalDocument(item.html??"",item.css??"",item.js??"");
  const rawCss=typeof item.css==="string"?item.css:"";
  const css=rawCss.trim()?sanitizeFestivalCss(rawCss,typeof item.id==="string"?item.id:"preview"):"";
  return NextResponse.json({valid:true,...document,css,bytes:document.bytes+Buffer.byteLength(css,"utf8")},{headers:{"Cache-Control":"no-store"}});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Invalid animation CSS."},{status:400});}
}
export async function PUT(request:NextRequest){
 const denied=await ownerAllowed(request,true);if(denied)return denied;
 let body:unknown;try{body=await request.json();}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 if(!body||typeof body!=="object"||Array.isArray(body)||!Array.isArray((body as Record<string,unknown>).items))return NextResponse.json({error:"Festival animation list is required."},{status:400});
 const rawItems=(body as {items:unknown[]}).items;
 if(rawItems.length>30)return NextResponse.json({error:"You can save up to 30 festival animations."},{status:400});
 const items=normalizeFestivalAnimations(rawItems);
 if(items.length!==rawItems.length)return NextResponse.json({error:"Every festival needs a valid unique ID and a name."},{status:400});
 if(new Set(items.map(item=>item.id)).size!==items.length)return NextResponse.json({error:"Festival IDs must be unique."},{status:400});
 let manualCount=0;
 try{
  for(const item of items){
   if(item.name.length<2)throw new Error("Festival name must contain at least 2 characters.");
   const raw=rawItems.find((x)=>x&&typeof x==="object"&&(x as Record<string,unknown>).id===item.id) as Record<string,unknown>;
   validateFestivalDocument(raw.html??"",raw.css??"",raw.js??"");
   if(item.css.trim())sanitizeFestivalCss(item.css,item.id);
   
   if(item.published&&item.enabled&&item.mode==="OFF")throw new Error(item.name+": choose AUTO or MANUAL before publishing.");
   if(item.published&&item.enabled&&!(item.html.trim()||item.css.trim()||item.js.trim()))throw new Error(item.name+": add valid CSS before publishing.");
   if(item.published&&item.enabled&&item.mode==="MANUAL")manualCount++;
   if(item.published&&item.enabled&&item.mode==="AUTO"){
    const window=getFestivalScheduleWindow(item);
    if(!window)throw new Error(item.name+": enter a valid schedule. PRE_FESTIVAL needs valid festival start/end dates; FIXED needs an end after start; DURATION needs a valid start and duration.");
   }
   item.updatedAt=new Date().toISOString();
  }
  if(manualCount>1)throw new Error("Only one enabled, published MANUAL festival can run at a time. Disable or unpublish the other one.");
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Festival animation validation failed."},{status:400});}
 const current=await readSettings();
 const next={...current,festivalAnimations:items};
 await db.siteSetting.upsert({where:{key:KEY},create:{key:KEY,value:next as Prisma.InputJsonValue},update:{value:next as Prisma.InputJsonValue}});
 return NextResponse.json({success:true,items},{headers:{"Cache-Control":"no-store, max-age=0"}});
}
