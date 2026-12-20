import type { Metadata } from "next";
import { db } from "@/lib/db";
import { NotLinked, PageHeader, dayLabel, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reviews · JEEVA Seller", robots: { index: false, follow: false } };

// Read-only view. Replies need a schema field that does not exist yet, so sellers cannot reply here.
export default async function ReviewsPage() {
  const seller = await resolveSellerPage("/seller/reviews");
  if (!seller) return <NotLinked />;

  const [reviews, grouped] = await Promise.all([
    db.review.findMany({
      where: { product: { sellerId: seller.id }, status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, rating: true, title: true, body: true, createdAt: true, product: { select: { title: true } } },
    }),
    db.review.groupBy({ by: ["rating"], where: { product: { sellerId: seller.id } }, _count: { _all: true } }),
  ]);

  const total = grouped.reduce((sum, g) => sum + g._count._all, 0);
  const weighted = grouped.reduce((sum, g) => sum + g.rating * g._count._all, 0);
  const average = total ? (weighted / total).toFixed(1) : "—";
  const low = grouped.filter((g) => g.rating <= 2).reduce((s, g) => s + g._count._all, 0);

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Reviews" description="What customers say about your products. You can read reviews here; JEEVA moderates them." />
        <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[["Average rating", average], ["Total reviews", total], ["Rated 1–2 stars", low], ["Five stars", grouped.find((g) => g.rating === 5)?._count._all ?? 0]].map(([k, v]) => (
            <div key={String(k)} className="border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512]">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">{k}</p>
              <p className="mt-3 font-display text-3xl tabular-nums">{v}</p>
            </div>
          ))}
        </section>
        <section className={panel} aria-label="Recent reviews">
          {reviews.length ? (
            <ul className="divide-y divide-white/10">
              {reviews.map((r) => (
                <li key={r.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#E7C990]" aria-label={`${r.rating} out of 5 stars`}>{"★".repeat(r.rating)}<span className="text-[#554C40]">{"★".repeat(5 - r.rating)}</span></span>
                    <span className="text-[#777168]">{dayLabel(r.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-sm text-[#F5F0E7]">{r.title}</p>
                  <p className="mt-1 text-sm text-[#A7A198]">{r.body}</p>
                  <p className="mt-2 text-[11px] text-[#777168]">On {r.product.title}</p>
                </li>
              ))}
            </ul>
          ) : <p className="py-8 text-center text-sm text-[#777168]">No published reviews yet.</p>}
        </section>
      </div>
    </main>
  );
}
