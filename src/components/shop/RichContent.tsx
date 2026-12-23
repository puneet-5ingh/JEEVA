import type { RichBlock } from "@/lib/rich-content";
import BeforeAfterSlider from "@/components/shop/BeforeAfterSlider";
import { sizedImage } from "@/lib/media-paths";

/** Premium product content below the product details. Text is plain text (never HTML). */
export default function RichContent({ blocks, productTitle }: { blocks: RichBlock[]; productTitle: string }) {
  if (!blocks.length) return null;
  return (
    <section aria-label="From the maker" className="mt-20 border-t border-neutral-200 pt-14">
      <div className="mb-12 text-center">
        <p className="text-[10px] uppercase tracking-[0.3em] text-[#9a7b46]">The details</p>
        <h2 className="mt-3 font-serif text-3xl sm:text-4xl">Crafted to be noticed up close</h2>
        <div className="mx-auto mt-5 h-px w-16 bg-[#b89b62]" />
      </div>
      <div className="space-y-16 sm:space-y-24">
        {blocks.map((block, index) => {
          if (block.type === "before_after") {
            return (
              <figure key={index} className="mx-auto max-w-5xl">
                {block.title && <h3 className="mb-6 text-center font-serif text-2xl sm:text-3xl">{block.title}</h3>}
                <BeforeAfterSlider beforeUrl={block.beforeUrl} afterUrl={block.afterUrl} beforeLabel={block.beforeLabel || "Before"} afterLabel={block.afterLabel || "After"} alt={productTitle} />
                {block.caption && <figcaption className="mt-4 text-center text-sm text-neutral-600">{block.caption}</figcaption>}
                <p className="mt-2 text-center text-[10px] uppercase tracking-[0.2em] text-neutral-400">Drag to compare</p>
              </figure>
            );
          }
          if (block.type === "feature") {
            return (
              <div key={index} className={`mx-auto grid max-w-6xl items-center gap-8 md:grid-cols-2 md:gap-14 ${block.imageSide === "right" ? "md:[&>*:first-child]:order-2" : ""}`}>
                <div className="overflow-hidden bg-[#eeeae2]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sizedImage(block.imageUrl, 1000) ?? block.imageUrl} alt={block.title} loading="lazy" className="aspect-[4/5] w-full object-cover transition duration-700 hover:scale-[1.03]" />
                </div>
                <div className="md:px-6">
                  <p className="text-[10px] uppercase tracking-[0.28em] text-[#9a7b46]">{String(index + 1).padStart(2, "0")}</p>
                  <h3 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">{block.title}</h3>
                  <div className="mt-5 h-px w-12 bg-[#b89b62]" />
                  <p className="mt-5 whitespace-pre-line text-sm leading-7 text-neutral-600">{block.text}</p>
                </div>
              </div>
            );
          }
          if (block.type === "highlights") {
            return (
              <div key={index} className="mx-auto max-w-6xl">
                {block.title && <h3 className="mb-8 text-center font-serif text-2xl sm:text-3xl">{block.title}</h3>}
                <div className={`grid gap-px overflow-hidden border border-[#b89b62]/25 bg-[#b89b62]/25 sm:grid-cols-2 ${block.items.length === 4 ? "lg:grid-cols-4" : block.items.length === 3 ? "lg:grid-cols-3" : ""}`}>
                  {block.items.map((item, i) => (
                    <div key={i} className="bg-[#fbf9f5] p-7 text-center">
                      <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[#b89b62]/50 font-serif text-sm text-[#8a6b34]">{i + 1}</span>
                      <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-[#171512]">{item.title}</p>
                      {item.text && <p className="mt-2 text-sm leading-6 text-neutral-600">{item.text}</p>}
                    </div>
                  ))}
                </div>
              </div>
            );
          }
          if (block.type === "image") {
            return (
              <figure key={index} className="mx-auto max-w-6xl">
                <div className="overflow-hidden bg-[#eeeae2]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sizedImage(block.imageUrl, 1600) ?? block.imageUrl} alt={block.caption || productTitle} loading="lazy" className="max-h-[80vh] w-full object-cover" />
                </div>
                {block.caption && <figcaption className="mt-4 text-center font-serif text-lg italic text-neutral-600">{block.caption}</figcaption>}
              </figure>
            );
          }
          return (
            <div key={index} className="mx-auto max-w-3xl text-center">
              {block.title && <h3 className="font-serif text-2xl sm:text-3xl">{block.title}</h3>}
              <p className="mt-5 whitespace-pre-line font-serif text-lg leading-8 text-neutral-700 sm:text-xl sm:leading-9">“{block.text}”</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
