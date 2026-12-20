import Link from "next/link";
import { db } from "@/lib/db";
import { Container } from "@/components/ui/Container";
import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Categories",
  description: "Browse every JEEVA category.",
  alternates: { canonical: absoluteUrl("/categories") },
  openGraph: { type: "website", url: absoluteUrl("/categories"), title: "Categories", description: "Browse every JEEVA category." },
  twitter: { card: "summary_large_image", title: "Categories", description: "Browse every JEEVA category." },
};

export default async function CategoriesPage() {
  const categories = await db.category.findMany({
    where: { isActive: true, parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      children: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, slug: true },
      },
      _count: { select: { products: true } },
    },
  });

  return (
    <main id="main-content" className="min-h-screen bg-[#F8F6F1]">
      <Container className="py-14 sm:py-20">
        <div className="mb-12 text-center">
          <p className="text-[10px] uppercase tracking-[0.3em] text-[#A17A3F]">Explore JEEVA</p>
          <h1 className="mt-4 font-display text-5xl sm:text-6xl">Shop by category</h1>
          <p className="mx-auto mt-4 max-w-xl text-sm text-[#777]">
            Discover collections across fashion, technology, home, beauty and everyday living.
          </p>
        </div>

        {categories.length === 0 ? (
          <div className="border border-black/10 bg-white p-10 text-center text-sm text-[#777]">
            Categories will appear here when they are activated in the JEEVA admin panel.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <article key={category.id} className="group overflow-hidden border border-black/10 bg-white">
                <Link href={`/category/${category.slug}`} className="block">
                  <div className="relative aspect-[5/3] overflow-hidden bg-[#171717]">
                    {category.bannerUrl || category.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={category.bannerUrl || category.imageUrl || ""}
                        alt={category.name}
                        loading="lazy"
                        className="h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-105 group-hover:opacity-100"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center font-display text-5xl text-[#D4AF72]">
                        {category.name}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                    <div className="absolute bottom-5 left-5 text-white">
                      <p className="text-[9px] uppercase tracking-[0.25em] text-[#D4AF72]">JEEVA COLLECTION</p>
                      <h2 className="mt-2 font-display text-3xl">{category.name}</h2>
                    </div>
                  </div>
                </Link>

                <div className="p-5">
                  {category.description && (
                    <p className="line-clamp-2 text-sm text-[#777]">{category.description}</p>
                  )}
                  {category.children.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {category.children.map((child) => (
                        <Link
                          key={child.id}
                          href={`/category/${child.slug}`}
                          className="border border-black/10 px-3 py-2 text-[10px] uppercase tracking-wider transition hover:border-[#B58E4F] hover:text-[#A17A3F]"
                        >
                          {child.name}
                        </Link>
                      ))}
                    </div>
                  )}
                  <Link
                    href={`/category/${category.slug}`}
                    className="mt-5 inline-block text-[10px] uppercase tracking-[0.2em] text-[#A17A3F]"
                  >
                    Explore collection →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </Container>
    </main>
  );
}
