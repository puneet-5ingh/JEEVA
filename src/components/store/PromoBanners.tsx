import Link from "next/link";
import { db } from "@/lib/db";
import { Container } from "@/components/ui/Container";
import { sizedImage } from "@/lib/media-paths";

/** Owner-managed promo banners for one placement. Renders nothing when no banner is live. */
export default async function PromoBanners({ placement }: { placement: "HOME_PROMO" | "SALE_TOP" }) {
  const now = new Date();
  const banners = await db.banner
    .findMany({
      where: { placement, isActive: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] },
      orderBy: { sortOrder: "asc" },
      take: 3,
    })
    .catch(() => []);
  if (!banners.length) return null;
  return (
    <section aria-label="Offers" className="bg-ivory py-8">
      <Container className={`grid gap-4 ${banners.length === 1 ? "" : banners.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3"}`}>
        {banners.map((banner) => {
          const body = (
            <div className="group relative isolate overflow-hidden bg-onyx text-ivory">
              <img src={sizedImage(banner.imageUrl, 1600) ?? banner.imageUrl} alt="" className={`w-full object-cover transition duration-700 group-hover:scale-[1.03] ${banners.length === 1 ? "h-56 sm:h-72" : "h-56"}`} />
              <div className="absolute inset-0 -z-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6">
                <p className="font-display text-2xl sm:text-3xl">{banner.title}</p>
                {banner.subtitle && <p className="mt-1 text-sm text-ivory/80">{banner.subtitle}</p>}
                {banner.ctaLabel && <span className="mt-3 inline-block border border-ivory/70 px-4 py-2 text-[10px] uppercase tracking-[0.2em]">{banner.ctaLabel}</span>}
              </div>
            </div>
          );
          return banner.linkUrl ? <Link key={banner.id} href={banner.linkUrl} aria-label={banner.title}>{body}</Link> : <div key={banner.id}>{body}</div>;
        })}
      </Container>
    </section>
  );
}
