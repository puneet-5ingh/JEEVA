import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
const DEFAULT = {
 header: { showHome:true, showShopAll:true, showNewArrivals:true, showBestSellers:true, showSale:true, showSearch:true, showAccount:true, showTrack:true, showBag:true },
 homepage: { trustBarEnabled:true, categoriesEnabled:true, categoriesEyebrow:"Explore JEEVA", categoriesTitle:"Shop by category", arrivalsEnabled:true, arrivalsEyebrow:"Just arrived", arrivalsTitle:"The latest edit", arrivalsDescription:"Fresh pieces selected for the season.", bestSellersEnabled:true, bestSellersEyebrow:"Loved at JEEVA", bestSellersTitle:"Best sellers", bestSellersDescription:"The pieces customers return to.", featuredEnabled:true, featuredEyebrow:"The JEEVA selection", featuredTitle:"Featured pieces", closingEnabled:true, closingEyebrow:"The art of unique living", closingTitle:"Make every choice feel like your own.", closingDescription:"Explore thoughtful pieces and discover a more personal expression of style. Find the details that make everyday living distinctly yours.", closingButtonLabel:"Discover JEEVA", closingButtonHref:"/categories" },
 footer: { topline:"Thoughtfully curated. Made to be yours.", toplineLinkLabel:"Explore collections", toplineLinkHref:"/categories", brandDescription:"A considered collection of distinctive pieces, curated for everyday living.", discoverHeading:"Discover", customerHeading:"Customer care", houseHeading:"The house", bottomNote:"Made for the considered life · India" }
};
export async function GET() {
 try {
  const row=await db.siteSetting.findUnique({where:{key:"storefront.studio"}});
  const v=row?.value && typeof row.value==="object" && !Array.isArray(row.value) ? row.value as Record<string,unknown> : {};
  return NextResponse.json({header:{...DEFAULT.header,...(v.header as object||{})},homepage:{...DEFAULT.homepage,...(v.homepage as object||{})},footer:{...DEFAULT.footer,...(v.footer as object||{})}},{headers:{"Cache-Control":"no-store, max-age=0"}});
 } catch { return NextResponse.json(DEFAULT,{headers:{"Cache-Control":"no-store, max-age=0"}}); }
}