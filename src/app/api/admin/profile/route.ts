import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
export const runtime="nodejs";
export async function GET(){const owner=await getOwnerSession();if(!owner)return NextResponse.json({error:"Unauthorized"},{status:401});const user=await db.user.findUnique({where:{id:owner.id},select:{id:true,name:true,email:true,role:true,createdAt:true}});return NextResponse.json({user},{headers:{"Cache-Control":"no-store"}})}
const schema=z.object({name:z.string().trim().min(2).max(80)});
export async function PATCH(request:NextRequest){const owner=await getOwnerSession();if(!owner)return NextResponse.json({error:"Unauthorized"},{status:401});if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:"Enter a valid name."},{status:400});const user=await db.user.update({where:{id:owner.id},data:{name:parsed.data.name},select:{id:true,name:true,email:true,role:true}});return NextResponse.json({success:true,user})}
