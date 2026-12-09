import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";
const KEY = "storefront.studio";
const DEFAULT = {
  header: { showHome: true, showShopAll: true, showNewArrivals: true, showBestSellers: true, showSale: true, showSearch: true, showAccount: true, showTrack: true, showBag: true },
  homepage: {
    trustBarEnabled: true, categoriesEnabled: true, categoriesEyebrow: "Explore JEEVA", categoriesTitle: "Shop by category",
    arrivalsEnabled: true, arrivalsEyebrow: "Just arrived", arrivalsTitle: "The latest edit", arrivalsDescription: "Fresh pieces selected for the season.",
    bestSellersEnabled: true, bestSellersEyebrow: "Loved at JEEVA", bestSellersTitle: "Best sellers", bestSellersDescription: "The pieces customers return to.",
    featuredEnabled: true, featuredEyebrow: "The JEEVA selection", featuredTitle: "Featured pieces",
    closingEnabled: true, closingEyebrow: "The art of unique living", closingTitle: "Make every choice feel like your own.", closingDescription: "Explore thoughtful pieces and discover a more personal expression of style. Find the details that make everyday living distinctly yours.", closingButtonLabel: "Discover JEEVA", closingButtonHref: "/categories"
  },
  footer: { topline: "Thoughtfully curated. Made to be yours.", toplineLinkLabel: "Explore collections", toplineLinkHref: "/categories", brandDescription: "A considered collection of distinctive pieces, curated for everyday living.", discoverHeading: "Discover", customerHeading: "Customer care", houseHeading: "The house", bottomNote: "Made for the considered life · India" }
};
const bool = (value: unknown, fallback: boolean) => typeof value === "boolean" ? value : fallback;
const str = (value: unknown, fallback: string, max = 220) => typeof value === "string" ? value.trim().slice(0, max) : fallback;
const href = (value: unknown, fallback: string) => { const s = str(value, fallback, 300); return (s.startsWith("/") && !s.startsWith("//")) || /^https:\/\//i.test(s) ? s : fallback; };
function normalize(value: unknown) {
  const d = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
  const h = d.header && typeof d.header === "object" ? d.header : {};
  const p = d.homepage && typeof d.homepage === "object" ? d.homepage : {};
  const f = d.footer && typeof d.footer === "object" ? d.footer : {};
  return {
    header: Object.fromEntries(Object.entries(DEFAULT.header).map(([k,v]) => [k, bool(h[k], v)])) as typeof DEFAULT.header,
    homepage: {
      ...Object.fromEntries(Object.entries(DEFAULT.homepage).map(([k,v]) => [k, typeof v === "boolean" ? bool(p[k], v) : str(p[k], v, k.includes("Description") ? 360 : 100)])),
      closingButtonHref: href(p.closingButtonHref, DEFAULT.homepage.closingButtonHref)
    } as typeof DEFAULT.homepage,
    footer: {
      ...Object.fromEntries(Object.entries(DEFAULT.footer).map(([k,v]) => [k, k.endsWith("Href") ? href(f[k], v) : str(f[k], v, 220)]))
    } as typeof DEFAULT.footer
  };
}
export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const row = await db.siteSetting.findUnique({ where: { key: KEY } });
  return NextResponse.json(normalize(row?.value));
}
export async function PUT(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid storefront settings." }, { status: 400 });
  const settings = normalize(body);
  await db.siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value: settings }, update: { value: settings } });
  return NextResponse.json({ success: true, ...settings });
}