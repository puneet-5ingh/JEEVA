import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { ProductPurchase } from "@/components/shop/ProductPurchase";
import { ProductCustomerActions } from "@/components/shop/ProductCustomerActions";
import { ProductReviews } from "@/components/shop/ProductReviews";

type ProductPageProps = {
  params: Promise<{ slug: string }>;
};

function formatINR(value: unknown) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;

  const product = await db.product.findFirst({
    where: {
      slug,
      status: "ACTIVE",
      deletedAt: null,
    },
  });

  if (!product) notFound();

  const [media, variants, brand, category, related] = await Promise.all([
    db.productMedia.findMany({
      where: { productId: product.id },
      orderBy: { sortOrder: "asc" },
    }),

    db.productVariant.findMany({
      where: {
        productId: product.id,
        isActive: true,
      },
      orderBy: { sku: "asc" },
    }),

    product.brandId
      ? db.brand.findUnique({
          where: { id: product.brandId },
          select: { id: true, name: true },
        })
      : Promise.resolve(null),

    db.category.findUnique({
      where: { id: product.categoryId },
      select: { id: true, name: true, slug: true, sizeGuide: true },
    }),

    db.product.findMany({
      where: { status: "ACTIVE", deletedAt: null, categoryId: product.categoryId, id: { not: product.id } },
      orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }],
      take: 4,
      include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 } },
    }),
  ]);

  const images = media.filter((item) => item.type === "IMAGE" && item.url);
  const videos = media.filter((item) => item.type === "VIDEO" && item.url);

  const availableStock = variants.reduce(
    (total, variant) => total + variant.stock,
    0
  );

  const inStock = availableStock > 0;

  const mappedVariants = variants.map((variant) => ({
    id: variant.id,
    sku: variant.sku,
    size: variant.size,
    colorName: variant.colorName,
    colorHex: variant.colorHex,
    price: (variant.price ?? product.price).toString(),
    stock: variant.stock,
  }));

  const basePrice = product.price.toString();
  const compareAtPrice = product.compareAtPrice
    ? Number(product.compareAtPrice)
    : null;

  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#171717]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <nav className="mb-7 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
          <Link href="/" className="transition hover:text-black">
            Home
          </Link>
          <span>/</span>
          {category && (
            <>
              <Link
                href={`/category/${category.slug}`}
                className="transition hover:text-black"
              >
                {category.name}
              </Link>
              <span>/</span>
            </>
          )}
          <span className="max-w-[220px] truncate text-neutral-900">
            {product.title}
          </span>
        </nav>

        <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
          <section>
            {images.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {images.map((image, index) => (
                  <div
                    key={image.id}
                    className={`group overflow-hidden bg-[#f0eee9] ${
                      index === 0
                        ? "col-span-2"
                        : "col-span-1"
                    }`}
                  >
                    <img
                      src={image.url}
                      alt={image.alt || product.title}
                      className={`w-full object-cover transition duration-500 group-hover:scale-110 ${
                        index === 0
                          ? "aspect-[4/5] max-h-[760px]"
                          : "aspect-[4/5]"
                      }`}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex aspect-[4/5] items-center justify-center bg-[#f0eee9] text-sm text-neutral-500">
                Product image coming soon
              </div>
            )}
            {videos.map((video) => <video key={video.id} controls playsInline preload="metadata" className="mt-3 w-full bg-black" aria-label={video.alt || product.title}><source src={video.url} /></video>)}
          </section>

          <section className="lg:sticky lg:top-8 lg:h-fit">
            <div className="mb-5 flex flex-wrap gap-2">
              {product.isNewArrival && (
                <span className="bg-black px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white">
                  New Arrival
                </span>
              )}

              {product.isBestSeller && (
                <span className="border border-[#b89b62] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8a6b34]">
                  Best Seller
                </span>
              )}

              {product.isFeatured && (
                <span className="border border-neutral-300 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em]">
                  Featured
                </span>
              )}

              {product.badge && (
                <span className="border border-neutral-300 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em]">
                  {product.badge}
                </span>
              )}
            </div>

            {brand && (
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#9a7b46]">
                {brand.name}
              </p>
            )}

            <h1 className="font-serif text-3xl leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              {product.title}
            </h1>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <span className="text-2xl font-medium">
                {formatINR(basePrice)}
              </span>

              {compareAtPrice !== null &&
                compareAtPrice > Number(basePrice) && (
                  <>
                    <span className="text-base text-neutral-400 line-through">
                      {formatINR(compareAtPrice)}
                    </span>
                    <span className="text-xs font-semibold text-[#8a6b34]">
                      {Math.round(
                        ((compareAtPrice - Number(basePrice)) /
                          compareAtPrice) *
                          100
                      )}
                      % OFF
                    </span>
                  </>
                )}
            </div>

            {product.ratingCount > 0 && (
              <p className="mt-3 text-sm text-neutral-600">
                ★ {Number(product.ratingAvg).toFixed(1)}
                <span className="ml-2 text-neutral-400">
                  ({product.ratingCount} reviews)
                </span>
              </p>
            )}

            <p className="mt-3 text-xs text-neutral-500">Product code: {variants[0]?.sku || "Available on selection"}</p>\n\n            <p className="mt-3 text-xs text-neutral-500">Product code: {variants[0]?.sku || "Available on selection"}</p>

            <div className="my-7 h-px bg-neutral-200" />

            {product.description && (
              <div className="mb-8">
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em]">
                  Product Description
                </h2>
                <p className="whitespace-pre-line text-sm leading-7 text-neutral-600">
                  {product.description}
                </p>
              </div>
            )}

            {inStock ? (
              <ProductPurchase
                variants={mappedVariants}
                basePrice={basePrice}
              />
            ) : (
              <div className="border border-neutral-300 bg-white p-5">
                <p className="font-semibold uppercase tracking-wider">
                  Currently unavailable
                </p>
                <p className="mt-2 text-sm text-neutral-500">
                  This product is currently out of stock.
                </p>
                <button
                  type="button"
                  disabled
                  className="mt-5 w-full cursor-not-allowed bg-neutral-300 px-6 py-4 text-xs font-semibold uppercase tracking-[0.2em] text-neutral-600"
                >
                  Out of Stock
                </button>
              </div>
            )}

            <ProductCustomerActions productId={product.id} title={product.title} slug={product.slug} />\n\n            {category?.sizeGuide && <details className="mt-6 border-y border-neutral-200 py-4"><summary className="cursor-pointer text-xs font-semibold uppercase tracking-[.18em]">Size guide · {category.sizeGuide.unit}</summary><div className="mt-4 overflow-x-auto"><p className="mb-3 text-sm">{category.sizeGuide.title}</p><pre className="whitespace-pre-wrap text-xs text-neutral-600">{JSON.stringify(category.sizeGuide.table, null, 2)}</pre></div></details>}\n\n            {product.specs && Object.keys(product.specs as Record<string, unknown>).length > 0 && <section className="mt-7"><h2 className="text-xs font-semibold uppercase tracking-[.2em]">Product specifications</h2><dl className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200">{Object.entries(product.specs as Record<string, unknown>).map(([key, value]) => <div key={key} className="flex justify-between gap-4 py-3 text-xs"><dt className="capitalize text-neutral-500">{key.replace(/([A-Z])/g, " $1")}</dt><dd className="text-right">{String(value)}</dd></div>)}</dl></section>}\n\n            <ProductCustomerActions productId={product.id} title={product.title} slug={product.slug} />

            {category?.sizeGuide && <details className="mt-6 border-y border-neutral-200 py-4"><summary className="cursor-pointer text-xs font-semibold uppercase tracking-[.18em]">Size guide · {category.sizeGuide.unit}</summary><div className="mt-4 overflow-x-auto"><p className="mb-3 text-sm">{category.sizeGuide.title}</p><pre className="whitespace-pre-wrap text-xs text-neutral-600">{JSON.stringify(category.sizeGuide.table, null, 2)}</pre></div></details>}

            {product.specs && Object.keys(product.specs as Record<string, unknown>).length > 0 && <section className="mt-7"><h2 className="text-xs font-semibold uppercase tracking-[.2em]">Product specifications</h2><dl className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200">{Object.entries(product.specs as Record<string, unknown>).map(([key, value]) => <div key={key} className="flex justify-between gap-4 py-3 text-xs"><dt className="capitalize text-neutral-500">{key.replace(/([A-Z])/g, " $1")}</dt><dd className="text-right">{String(value)}</dd></div>)}</dl></section>}

            <div className="my-8 h-px bg-neutral-200" />

            <div className="grid grid-cols-2 gap-4 text-xs text-neutral-600">
              <div className="border border-neutral-200 bg-white p-4">
                <p className="font-semibold uppercase tracking-wider text-neutral-900">
                  Secure Shopping
                </p>
                <p className="mt-2">Protected checkout experience</p>
              </div>

              <div className="border border-neutral-200 bg-white p-4">
                <p className="font-semibold uppercase tracking-wider text-neutral-900">
                  JEEVA Quality
                </p>
                <p className="mt-2">Carefully selected products</p>
              </div>
            </div>

            {category && (
              <p className="mt-7 text-xs text-neutral-500">
                Category:{" "}
                <Link
                  href={`/category/${category.slug}`}
                  className="font-medium text-neutral-900 underline underline-offset-4"
                >
                  {category.name}
                </Link>
              </p>
            )}
          </section>
        </div>
        <ProductReviews productId={product.id} />
        {related.length > 0 && <section className="mt-20 border-t border-neutral-200 pt-12"><p className="text-[10px] uppercase tracking-[.25em] text-[#9a7b46]">Complete the edit</p><h2 className="mt-3 font-serif text-3xl">You may also like</h2><div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-4">{related.map((item) => <Link key={item.id} href={`/products/${item.slug}`} className="group"><div className="overflow-hidden bg-[#f0eee9]">{item.media[0]?.url ? <img src={item.media[0].url} alt={item.title} className="aspect-[4/5] w-full object-cover transition duration-500 group-hover:scale-105"/> : <div className="aspect-[4/5]"/>}</div><p className="mt-3 text-sm">{item.title}</p><p className="mt-1 text-xs text-neutral-500">{formatINR(item.price)}</p></Link>)}</div></section>}
      </div>
    </main>
  );
}

