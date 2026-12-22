import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import InfiniteProductGrid from "@/components/store/InfiniteProductGrid";
import { loadListPage, SALE_THRESHOLDS } from "@/lib/store-lists";
import PromoBanners from "@/components/store/PromoBanners";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Sale",
  description: "Discover considered JEEVA pieces with genuine price reductions.",
};

const validThresholds = SALE_THRESHOLDS;

export default async function SalePage({
  searchParams,
}: {
  searchParams: Promise<{ discount?: string }>;
}) {
  const params = await searchParams;
  const parsed = Number(params.discount ?? 0);
  const threshold = validThresholds.includes(parsed) ? parsed : 0;

  // First 24 sale pieces (deepest discount first); the rest load as the shopper scrolls.
  let page: Awaited<ReturnType<typeof loadListPage>> = null;
  let failed = false;
  try {
    page = await loadListPage("sale", "", { discount: threshold ? String(threshold) : undefined }, 0);
  } catch {
    failed = true;
  }
  const total = page?.total ?? 0;
  const listQuery = `kind=sale${threshold ? `&discount=${threshold}` : ""}`;

  return (
    <main id="main-content" className="min-h-[65vh] bg-ivory">
      <PromoBanners placement="SALE_TOP" />
      <section className="bg-onyx py-14 text-center text-ivory sm:py-20">
        <Container>
          <p className="text-[9px] uppercase tracking-[0.34em] text-gold">Specially selected · JEEVA</p>
          <h1 className="mt-4 font-display text-5xl sm:text-7xl">The Sale Edit</h1>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-ivory/55">
            Considered pieces, now at a more considered price. Every reduction is calculated from the product&apos;s actual compare-at price.
          </p>
        </Container>
      </section>
      <Container className="py-12 sm:py-16">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[9px] uppercase tracking-[0.25em] text-gold-deep">Shop by discount</p>
            <h2 className="mt-2 font-display text-3xl">{threshold ? `${threshold}% off & above` : "All sale pieces"}</h2>
          </div>
          <p className="text-xs text-onyx/50">{total} products</p>
        </div>
        <nav aria-label="Filter sale products by discount" className="mb-10 flex flex-wrap gap-2">
          <Link href="/sale" scroll={false} aria-current={threshold === 0 ? "page" : undefined} className={`border px-4 py-2.5 text-[9px] uppercase tracking-[0.16em] transition ${threshold === 0 ? "border-onyx bg-onyx text-white" : "border-onyx/20 bg-white hover:border-gold-deep"}`}>All sale</Link>
          {validThresholds.map((value) => <Link key={value} href={`/sale?discount=${value}`} scroll={false} aria-current={threshold === value ? "page" : undefined} className={`border px-4 py-2.5 text-[9px] uppercase tracking-[0.16em] transition ${threshold === value ? "border-onyx bg-onyx text-white" : "border-onyx/20 bg-white hover:border-gold-deep"}`}>{value}% OFF+</Link>)}
        </nav>
        {failed ? <p className="border border-onyx/10 bg-white p-6 text-sm">Sale products are temporarily unavailable. Please refresh in a moment.</p> : <InfiniteProductGrid initial={page?.products ?? []} total={total} listQuery={listQuery} emptyTitle="No products in this sale range" emptyMessage="Try another discount level or return to all sale pieces." />}
      </Container>
    </main>
  );
}
