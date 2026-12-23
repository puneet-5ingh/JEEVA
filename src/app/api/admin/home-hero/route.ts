import { revalidateTag } from "next/cache";
import { isLocalImagePath } from "@/lib/media-paths";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
export const dynamic = "force-dynamic";
const KEY = "store.home-hero";
const DEFAULT = { enabled:true, eyebrow:"The JEEVA collection · India", title:"The art of considered living", description:"Discover thoughtful pieces, considered essentials and signature styles curated for everyday distinction.", primaryLabel:"Explore the collection", primaryHref:"/categories", secondaryLabel:"Discover new arrivals", secondaryHref:"/collections/new-arrivals", imageUrl:"", imageAlt:"JEEVA featured collection", imageEyebrow:"A quieter kind of statement", imageCaption:"The art of considered living", imageFooter:"Est. JEEVA", theme:"dark" };
function normalize(value: unknown) {
 const d=value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
 const str=(k:string,max:number):string=>typeof d[k]==="string"?(d[k] as string).trim().slice(0,max):String(DEFAULT[k as keyof typeof DEFAULT]);
 return { enabled:d.enabled!==false, eyebrow:str("eyebrow",90), title:str("title",100), description:str("description",300), primaryLabel:str("primaryLabel",40), primaryHref:str("primaryHref",300), secondaryLabel:str("secondaryLabel",40), secondaryHref:str("secondaryHref",300), imageUrl:str("imageUrl",1000), imageAlt:str("imageAlt",160), imageEyebrow:str("imageEyebrow",80), imageCaption:str("imageCaption",100), imageFooter:str("imageFooter",40), theme:d.theme==="ivory"?"ivory":"dark" };
}
const validHref=(s:string)=>s.startsWith("/")&&!s.startsWith("//")||/^https:\/\/[^\s]+$/i.test(s);
export async function GET(){ const owner=await getOwnerSession(); if(!owner)return NextResponse.json({error:"Unauthorized"},{status:401}); const row=await db.siteSetting.findUnique({where:{key:KEY}}); return NextResponse.json(normalize(row?.value)); }
export async function PUT(req:NextRequest){
 const owner=await getOwnerSession(); if(!owner)return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginRequest(req))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
 let body:unknown; try{body=await req.json();}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid hero settings."},{status:400});
 const hero=normalize(body); if(!hero.title||!hero.description||!hero.primaryLabel||!hero.secondaryLabel)return NextResponse.json({error:"Hero title, description and both button labels are required."},{status:400});
 if(!validHref(hero.primaryHref)||!validHref(hero.secondaryHref))return NextResponse.json({error:"Button links must be site paths starting with / or secure HTTPS URLs."},{status:400});
 if(hero.imageUrl&&!isLocalImagePath(hero.imageUrl)){try{if(!["https:","http:"].includes(new URL(hero.imageUrl).protocol))throw new Error();}catch{return NextResponse.json({error:"Hero image must be a valid HTTP or HTTPS URL."},{status:400});}}
 await db.siteSetting.upsert({where:{key:KEY},create:{key:KEY,value:hero},update:{value:hero}}); revalidateTag("storefront-home",{expire:0}); // show the change on the home page now
 return NextResponse.json({success:true,...hero});
}
