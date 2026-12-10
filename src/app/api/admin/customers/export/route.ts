import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
export const dynamic="force-dynamic";
function csv(v:unknown){const s=v===null||v===undefined?"":String(v);return '"'+s.replace(/"/g,'""')+'"'}
export async function GET(request:NextRequest){
 if(!await getOwnerSession())return NextResponse.json({error:"Owner authentication required."},{status:401});
 const p=request.nextUrl.searchParams,q=(p.get("q")||"").trim().slice(0,100),account=["ACTIVE","DISABLED"].includes(p.get("account")||"")?p.get("account"):undefined,marketing=["YES","NO"].includes(p.get("marketing")||"")?p.get("marketing"):undefined;
 const where={role:"CUSTOMER" as const,...(account?{isActive:account==="ACTIVE"}:{}),...(marketing?{consentMarketing:marketing==="YES"}:{}),...(q?{OR:[{name:{contains:q,mode:"insensitive" as const}},{email:{contains:q,mode:"insensitive" as const}},{phone:{contains:q}}]}:{})};
 const users=await db.user.findMany({where,orderBy:{createdAt:"desc"},take:5001,select:{name:true,email:true,phone:true,isActive:true,consentMarketing:true,createdAt:true,_count:{select:{orders:true}}}});
 const truncated=users.length>5000,header=["Name","Email","Phone","Account status","Marketing consent","Joined","Order count"],rows=users.slice(0,5000).map(u=>[u.name,u.email,u.phone,u.isActive?"ACTIVE":"DISABLED",u.consentMarketing?"OPTED_IN":"NO_CONSENT",u.createdAt.toISOString(),u._count.orders]);
 return new NextResponse("\uFEFF"+[header,...rows].map(row=>row.map(csv).join(",")).join("\r\n"),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="jeeva-customers-'+new Date().toISOString().slice(0,10)+'.csv"',"Cache-Control":"no-store","X-Export-Truncated":truncated?"true":"false"}});
}