import type { Metadata } from "next";
import { db } from "@/lib/db";
import { publicProductWhere, discountPercent } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { ProductGrid } from "@/components/store/ProductGrid";
import type { StoreProduct } from "@/components/shop/CategoryProductCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Sale | JEEVA",
  description: "Discover considered JEEVA pieces with genuine price reductions.",
};

const validThresholds = [10, 20, 30, 40, 50];

export default async function SalePage({
  searchParams,
}: {
  searchParams: Promise<{ discount?: string }>;
}) {
  const params = await searchParams;
  const parsed = Number(params.discount ?? 0);
  const threshold = validThresholds.includes(parsed) ? parsed : 0;

  let products: StoreProduct[] = [];
  let failed = false;
  try {
    const rows = await db.product.findMany({
      where: { ...publicProductWhere, compareAtPrice: { not: null } },
      orderBy: [{ createdAt: "desc" }],
      take: 250,
      include: {
        media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 },
        brand: { select: { name: true } },
        variants: { where: { isActive: true }, select: { stock: true } },
      },
    });
    products = rows
      .map((item) => ({
        id: item.id,
        title: item.title,
        slug: item.slug,
        price: item.price.toString(),
        compareAtPrice: item.compareAtPrice?.toString() ?? null,
        badge: item.badge,
        image: item.media[0]?.url ?? null,
        brandName: item.brand?.name ?? null,
        inStock: item.variants.some((variant) => variant.stock > 0),
        isNewArrival: item.isNewArrival,
        discount: discountPercent(Number(item.price), item.compareAtPrice ? Number(item.compareAtPrice) : null),
      }))
      .filter((item) => item.discount > 0 && item.discount >= threshold)
      .sort((a, b) => b.discount - a.discount)
      .map(({ discount: _discount, ...item }) => item);
  } catch {
    failed = true;
  }

  return (
    <main id="main-content" className="min-h-[65vh] bg-ivory">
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
          <p className="text-xs text-onyx/50">{products.length} products</p>
        </div>
        <nav aria-label="Filter sale products by discount" className="mb-10 flex flex-wrap gap-2">
          <a href="/sale" aria-current={threshold === 0 ? "page" : undefined} className={`border px-4 py-2.5 text-[9px] uppercase tracking-[0.16em] transition ${threshold === 0 ? "border-onyx bg-onyx text-white" : "border-onyx/20 bg-white hover:border-gold-deep"}`}>All sale</a>
          {validThresholds.map((value) => <a key={value} href={`/sale?discount=${value}`} aria-current={threshold === value ? "page" : undefined} className={`border px-4 py-2.5 text-[9px] uppercase tracking-[0.16em] transition ${threshold === value ? "border-onyx bg-onyx text-white" : "border-onyx/20 bg-white hover:border-gold-deep"}`}>{value}% OFF+</a>)}
        </nav>
        {failed ? <p className="border border-onyx/10 bg-white p-6 text-sm">Sale products are temporarily unavailable. Please refresh in a moment.</p> : <ProductGrid products={products} emptyTitle="No products in this sale range" emptyMessage="Try another discount level or return to all sale pieces." />}
      </Container>
    </main>
  );
}
