import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  normalizeFestivalAnimations,
  getActiveFestivalAnimation,
  sanitizeFestivalCss,
} from "@/lib/festival-animation";
export const dynamic = "force-dynamic";
const DEFAULT = {
 festival:{mode:"OFF",festival:"DIWALI",startDate:"",endDate:"",showDesktop:true,showMobile:true,effectsEnabled:true},
 header:{showHome:true,showShopAll:true,showNewArrivals:true,showBestSellers:true,showSale:true,showSearch:true,showAccount:true,showTrack:true,showBag:true},
 homepage:{trustBarEnabled:true,trustItems:[{heading:"Curated edits",sub:"Considered collections"},{heading:"Secure checkout",sub:"Protected payments"},{heading:"Delivery updates",sub:"Track your order"},{heading:"Made for India",sub:"INR pricing"}],categoriesEnabled:true,categoriesEyebrow:"Explore JEEVA",categoriesTitle:"Shop by category",arrivalsEnabled:true,arrivalsEyebrow:"Just arrived",arrivalsTitle:"The latest edit",arrivalsDescription:"Fresh pieces selected for the season.",bestSellersEnabled:true,bestSellersEyebrow:"Loved at JEEVA",bestSellersTitle:"Best sellers",bestSellersDescription:"The pieces customers return to.",featuredEnabled:true,featuredEyebrow:"The JEEVA selection",featuredTitle:"Featured pieces",closingEnabled:true,closingEyebrow:"The art of unique living",closingTitle:"Make every choice feel like your own.",closingDescription:"Explore thoughtful pieces and discover a more personal expression of style.",closingButtonLabel:"Discover JEEVA",closingButtonHref:"/categories"},
 category:{categoryHero:{enabled:false,eyebrow:"Discover JEEVA",title:"",description:"",showProductCount:true,showDisplayType:true},heroEyebrow:"Discover JEEVA",arrivalsEyebrow:"Just landed",arrivalsTitle:"New Arrivals",arrivalsDescription:"The latest additions to this collection.",allEyebrow:"The complete collection",allTitlePrefix:"All",allDescription:"Explore every available product in this category.",emptyTitle:"Coming soon",emptyDescription:"Products for this collection will appear here.",showBreadcrumb:true,showSubcategoryLinks:true,showProductCounts:true},
 footer:{topline:"Thoughtfully curated. Made to be yours.",toplineLinkLabel:"Explore collections",toplineLinkHref:"/categories",brandDescription:"A considered collection of distinctive pieces, curated for everyday living.",discoverHeading:"Discover",customerHeading:"Customer care",houseHeading:"The house",bottomNote:"Made for the considered life · India",discoverLinks:[{label:"Shop all categories",href:"/categories"},{label:"New arrivals",href:"/collections/new-arrivals"},{label:"Best sellers",href:"/collections/best-sellers"},{label:"Featured edit",href:"/collections/featured"},{label:"Sale",href:"/sale"}],customerLinks:[{label:"My account",href:"/account"},{label:"Track an order",href:"/track"},{label:"Shopping bag",href:"/cart"},{label:"Contact JEEVA",href:"/contact"},{label:"Secure checkout",href:"/checkout"}],houseLinks:[{label:"Our story",href:"/about"},{label:"Search the store",href:"/search"},{label:"Home",href:"/"}]}
};
export async function GET(){
 try{
  const row=await db.siteSetting.findUnique({where:{key:"storefront.studio"}});
  const v=row?.value&&typeof row.value==="object"&&!Array.isArray(row.value)?row.value as Record<string,unknown>:{};
  const obj=(x:unknown)=>x&&typeof x==="object"&&!Array.isArray(x)?x as object:{};
  const candidate = getActiveFestivalAnimation(
   normalizeFestivalAnimations(v.festivalAnimations),
   Date.now()
  );

  let activeFestivalAnimation = null;

  if (candidate) {
   try {
    activeFestivalAnimation = {
     ...candidate,
     css: candidate.css.trim()
      ? sanitizeFestivalCss(candidate.css, candidate.id)
      : ""
    };
   } catch {
    activeFestivalAnimation = null;
   }
  }

  return NextResponse.json({
   header:{...DEFAULT.header,...obj(v.header)},
   festival:{...DEFAULT.festival,...obj(v.festival)},
   homepage:{...DEFAULT.homepage,...obj(v.homepage)},
   category:{...DEFAULT.category,...obj(v.category)},
   footer:{...DEFAULT.footer,...obj(v.footer)},
   activeFestivalAnimation
  },{headers:{"Cache-Control":"no-store, max-age=0"}});
 }catch{
  return NextResponse.json(
   {...DEFAULT,activeFestivalAnimation:null},
   {headers:{"Cache-Control":"no-store, max-age=0"}}
  );
 }
}