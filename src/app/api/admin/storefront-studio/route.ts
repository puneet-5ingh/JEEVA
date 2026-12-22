import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";

export const dynamic = "force-dynamic";
const KEY = "storefront.studio";
const DEFAULT = {
  festival: { mode:"OFF", festival:"DIWALI", startDate:"", endDate:"", showDesktop:true, showMobile:true, effectsEnabled:true },
  header: { showHome:true, showShopAll:true, showNewArrivals:true, showBestSellers:true, showSale:true, showSearch:true, showAccount:true, showTrack:true, showBag:true, logoAnimation:"FADE" },
  homepage: {
    trustBarEnabled:true, trustItems:[{heading:"Curated edits",sub:"Considered collections"},{heading:"Secure checkout",sub:"Protected payments"},{heading:"Delivery updates",sub:"Track your order"},{heading:"Made for India",sub:"INR pricing"}],
    categoriesEnabled:true,categoriesEyebrow:"Explore JEEVA",categoriesTitle:"Shop by category",
    arrivalsEnabled:true,arrivalsEyebrow:"Just arrived",arrivalsTitle:"The latest edit",arrivalsDescription:"Fresh pieces selected for the season.",
    bestSellersEnabled:true,bestSellersEyebrow:"Loved at JEEVA",bestSellersTitle:"Best sellers",bestSellersDescription:"The pieces customers return to.",
    featuredEnabled:true,featuredEyebrow:"The JEEVA selection",featuredTitle:"Featured pieces",
    closingEnabled:true,closingEyebrow:"The art of unique living",closingTitle:"Make every choice feel like your own.",closingDescription:"Explore thoughtful pieces and discover a more personal expression of style. Find the details that make everyday living distinctly yours.",closingButtonLabel:"Discover JEEVA",closingButtonHref:"/categories"
  },
  category: { categoryHero:{enabled:false,eyebrow:"Discover JEEVA",title:"",description:"",showProductCount:true,showDisplayType:true}, fashionRail:{enabled:true,mode:"RUNWAY",title:"New Arrivals",eyebrow:"JEEVA · The boutique edit",description:"Discover the latest pieces, presented one look at a time.",useAllProducts:true,productIds:[]}, heroEyebrow:"Discover JEEVA", arrivalsEyebrow:"Just landed", arrivalsTitle:"New Arrivals", arrivalsDescription:"The latest additions to this collection.", allEyebrow:"The complete collection", allTitlePrefix:"All", allDescription:"Explore every available product in this category.", emptyTitle:"Coming soon", emptyDescription:"Products for this collection will appear here.", showBreadcrumb:true, showSubcategoryLinks:true, showProductCounts:true },
  footer: {
    topline:"Thoughtfully curated. Made to be yours.",toplineLinkLabel:"Explore collections",toplineLinkHref:"/categories",
    brandDescription:"A considered collection of distinctive pieces, curated for everyday living.",
    discoverHeading:"Discover",customerHeading:"Customer care",houseHeading:"The house",bottomNote:"Made for the considered life · India",
    discoverLinks:[{label:"Shop all categories",href:"/categories"},{label:"New arrivals",href:"/collections/new-arrivals"},{label:"Best sellers",href:"/collections/best-sellers"},{label:"Featured edit",href:"/collections/featured"},{label:"Sale",href:"/sale"}],
    customerLinks:[{label:"My account",href:"/account"},{label:"Track an order",href:"/track"},{label:"Shopping bag",href:"/cart"},{label:"Contact JEEVA",href:"/contact"},{label:"Secure checkout",href:"/checkout"}],
    houseLinks:[{label:"Our story",href:"/about"},{label:"Search the store",href:"/search"},{label:"Home",href:"/"}]
  }
};
const bool=(v:unknown,d:boolean)=>typeof v==="boolean"?v:d;
const str=(v:unknown,d:string,max=220)=>typeof v==="string"?v.trim().slice(0,max):d;
const href=(v:unknown,d:string)=>{const s=str(v,d,300);return (s.startsWith("/")&&!s.startsWith("//"))||/^https:\/\//i.test(s)?s:d;};
const dateOnly=(v:unknown)=>{const value=str(v,"",10);if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return "";const date=new Date(`${value}T00:00:00.000Z`);return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value?value:"";};
function links(v:unknown,fallback:{label:string;href:string}[]){if(!Array.isArray(v))return fallback;return v.slice(0,12).map((x,i)=>({label:str(x?.label,fallback[i]?.label??"Link",60),href:href(x?.href,fallback[i]?.href??"/")})).filter(x=>x.label);}
function trust(v:unknown,fallback:{heading:string;sub:string}[]){if(!Array.isArray(v))return fallback;return v.slice(0,4).map((x,i)=>({heading:str(x?.heading,fallback[i]?.heading??"Service",50),sub:str(x?.sub,fallback[i]?.sub??"",80)}));}
function normalize(value:unknown){
 const d=value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,any>:{};
 const h=d.header&&typeof d.header==="object"?d.header:{},p=d.homepage&&typeof d.homepage==="object"?d.homepage:{},c=d.category&&typeof d.category==="object"?d.category:{},f=d.footer&&typeof d.footer==="object"?d.footer:{};
 const rail=c.fashionRail&&typeof c.fashionRail==="object"?c.fashionRail:{};
 const fest=d.festival&&typeof d.festival==="object"?d.festival:{};
 return {
  header:{...Object.fromEntries(Object.entries(DEFAULT.header).filter(([k])=>k!=="logoAnimation").map(([k,v])=>[k,bool(h[k],v as boolean)])),logoAnimation:["FADE","NONE","SHIMMER"].includes(h.logoAnimation)?h.logoAnimation:"FADE"} as typeof DEFAULT.header,
  festival:{mode:fest.mode==="AUTO"||fest.mode==="MANUAL"||fest.mode==="OFF"?fest.mode:DEFAULT.festival.mode,festival:["DIWALI","HOLI","EID","CHRISTMAS","NAVRATRI","INDEPENDENCE_DAY","REPUBLIC_DAY","ONAM","PONGAL"].includes(fest.festival)?fest.festival:DEFAULT.festival.festival,startDate:dateOnly(fest.startDate),endDate:dateOnly(fest.endDate),showDesktop:bool(fest.showDesktop,DEFAULT.festival.showDesktop),showMobile:bool(fest.showMobile,DEFAULT.festival.showMobile),effectsEnabled:bool(fest.effectsEnabled,DEFAULT.festival.effectsEnabled)},
  homepage:{...Object.fromEntries(Object.entries(DEFAULT.homepage).filter(([k])=>k!=="trustItems").map(([k,v])=>[k,typeof v==="boolean"?bool(p[k],v):str(p[k],String(v),k.toLowerCase().includes("description")?360:100)])),trustItems:trust(p.trustItems,DEFAULT.homepage.trustItems),closingButtonHref:href(p.closingButtonHref,DEFAULT.homepage.closingButtonHref)} as typeof DEFAULT.homepage,
  category:{...Object.fromEntries(Object.entries(DEFAULT.category).filter(([k])=>!["showBreadcrumb","showSubcategoryLinks","showProductCounts","fashionRail","categoryHero"].includes(k)).map(([k,v])=>[k,str(c[k],String(v),260)])),categoryHero:{enabled:bool(c.categoryHero?.enabled,DEFAULT.category.categoryHero.enabled),eyebrow:str(c.categoryHero?.eyebrow,DEFAULT.category.categoryHero.eyebrow,100),title:str(c.categoryHero?.title,DEFAULT.category.categoryHero.title,100),description:str(c.categoryHero?.description,DEFAULT.category.categoryHero.description,260),showProductCount:bool(c.categoryHero?.showProductCount,DEFAULT.category.categoryHero.showProductCount),showDisplayType:bool(c.categoryHero?.showDisplayType,DEFAULT.category.categoryHero.showDisplayType)},fashionRail:{enabled:bool(rail.enabled,DEFAULT.category.fashionRail.enabled),mode:rail.mode==="BOUTIQUE_RAIL"?"BOUTIQUE_RAIL":"RUNWAY",title:str(rail.title,DEFAULT.category.fashionRail.title,100),eyebrow:str(rail.eyebrow,DEFAULT.category.fashionRail.eyebrow,100),description:str(rail.description,DEFAULT.category.fashionRail.description,260),useAllProducts:bool(rail.useAllProducts,DEFAULT.category.fashionRail.useAllProducts),productIds:Array.isArray(rail.productIds)?Array.from(new Set(rail.productIds.filter((id:unknown)=>typeof id==="string"&&id.length>0))).slice(0,60):[]},showBreadcrumb:bool(c.showBreadcrumb,DEFAULT.category.showBreadcrumb),showSubcategoryLinks:bool(c.showSubcategoryLinks,DEFAULT.category.showSubcategoryLinks),showProductCounts:bool(c.showProductCounts,DEFAULT.category.showProductCounts)} as typeof DEFAULT.category,
  footer:{...Object.fromEntries(Object.entries(DEFAULT.footer).filter(([k])=>!["discoverLinks","customerLinks","houseLinks"].includes(k)).map(([k,v])=>[k,k.endsWith("Href")?href(f[k],String(v)):str(f[k],String(v),220)])),discoverLinks:links(f.discoverLinks,DEFAULT.footer.discoverLinks),customerLinks:links(f.customerLinks,DEFAULT.footer.customerLinks),houseLinks:links(f.houseLinks,DEFAULT.footer.houseLinks)} as typeof DEFAULT.footer
 };
}
export async function GET(){const owner=await getOwnerSession();if(!owner)return NextResponse.json({error:"Unauthorized"},{status:401});const row=await db.siteSetting.findUnique({where:{key:KEY}});return NextResponse.json(normalize(row?.value));}
export async function PUT(request:NextRequest){
 const owner=await getOwnerSession();if(!owner)return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
 let body:unknown;try{body=await request.json();}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid storefront settings."},{status:400});
 const settings=normalize(body);
 const current=await db.siteSetting.findUnique({where:{key:KEY}});
 const currentValue=current?.value&&typeof current.value==="object"&&!Array.isArray(current.value)?current.value as Record<string,unknown>:{};
 const nextSettings={...settings,...(Array.isArray(currentValue.festivalAnimations)?{festivalAnimations:currentValue.festivalAnimations}:{})};
 await db.siteSetting.upsert({where:{key:KEY},create:{key:KEY,value:nextSettings},update:{value:nextSettings}}); revalidateTag("storefront-home",{expire:0}); // show the change on the home page now
 return NextResponse.json({success:true,...settings});
}