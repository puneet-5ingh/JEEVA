import { NextResponse } from "next/server";
import { LIST_PAGE_SIZE, loadListPage, type ListKind } from "@/lib/store-lists";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const KINDS: ListKind[] = ["search", "sale", "collection", "seller"];

// Next page of a store list (Search, Sale, Collections, Seller store) as the shopper scrolls. Public catalogue only.
export async function GET(request: Request) {
  const limited = rateLimit(`store-list:${clientKey(request)}`, 120, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") as ListKind;
  if (!KINDS.includes(kind)) return NextResponse.json({ error: "Unknown list." }, { status: 400 });
  const key = (url.searchParams.get("key") ?? "").slice(0, 120);
  const offset = Math.max(0, Math.min(5000, Number.parseInt(url.searchParams.get("offset") ?? "0", 10) || 0));
  const params = Object.fromEntries([...url.searchParams.entries()].filter(([name]) => !["kind", "key", "offset"].includes(name)).map(([name, value]) => [name, value.slice(0, 120)]));
  const page = await loadListPage(kind, key, params, offset, LIST_PAGE_SIZE + 1);
  if (!page) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json(
    { products: page.products.slice(0, LIST_PAGE_SIZE), hasMore: page.products.length > LIST_PAGE_SIZE },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } },
  );
}
