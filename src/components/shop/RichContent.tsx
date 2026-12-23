import type { ContentBlock } from "@/lib/rich-content";
import BeforeAfterSlider from "@/components/shop/BeforeAfterSlider";
import VideoReel from "@/components/shop/VideoReel";
import { sizedImage } from "@/lib/media-paths";

/** Anchor id of a content section (used by the sticky section menu). */
export const sectionId = (index: number) => `section-${index + 1}`;

const Tick = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={`shrink-0 ${className}`}><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Cross = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={`shrink-0 ${className}`}><path d="m4.5 4.5 7 7m0-7-7 7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
);

/** Premium product content below the product details. Text is plain text (never HTML). */
export default function RichContent({ blocks, productTitle }: { blocks: ContentBlock[]; productTitle: string }) {
  if (!blocks.length) return null;
  return (
    <section aria-label="From the maker" className="mt-16 border-t border-neutral-200 pt-14">
      {!blocks.some((block) => block.nav) && (
        <div className="mb-12 text-center">
          <p className="text-[10px] uppercase tracking-[0.3em] text-[#9a7b46]">The details</p>
          <h2 className="mt-3 font-serif text-3xl sm:text-4xl">Crafted to be noticed up close</h2>
          <div className="mx-auto mt-5 h-px w-16 bg-[#b89b62]" />
        </div>
      )}
      <div className="space-y-16 sm:space-y-24">
        {blocks.map((block, index) => (
          <div key={index} id={sectionId(index)} className="scroll-mt-36">
            <Block block={block} index={index} productTitle={productTitle} />
          </div>
        ))}
      </div>
    </section>
  );
}

function Block({ block, index, productTitle }: { block: ContentBlock; index: number; productTitle: string }) {
  switch (block.type) {
    case "before_after":
      return (
        <figure className="mx-auto max-w-5xl">
          {block.title && <h3 className="mb-6 text-center font-serif text-2xl sm:text-3xl">{block.title}</h3>}
          <BeforeAfterSlider beforeUrl={block.beforeUrl} afterUrl={block.afterUrl} beforeLabel={block.beforeLabel || "Before"} afterLabel={block.afterLabel || "After"} alt={productTitle} />
          {block.caption && <figcaption className="mt-4 text-center text-sm text-neutral-600">{block.caption}</figcaption>}
          <p className="mt-2 text-center text-[10px] uppercase tracking-[0.2em] text-neutral-400">Drag to compare</p>
        </figure>
      );

    case "feature":
      return (
        <div className={`mx-auto grid max-w-6xl items-center gap-8 md:grid-cols-2 md:gap-14 ${block.imageSide === "right" ? "md:[&>*:first-child]:order-2" : ""}`}>
          <div className="overflow-hidden rounded-2xl bg-[#eeeae2]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sizedImage(block.imageUrl, 1000) ?? block.imageUrl} alt={block.title} loading="lazy" className="aspect-[4/5] w-full object-cover transition duration-700 hover:scale-[1.03]" />
          </div>
          <div className="md:px-6">
            <p className="text-[10px] uppercase tracking-[0.28em] text-[#9a7b46]">{block.eyebrow || String(index + 1).padStart(2, "0")}</p>
            <h3 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">{block.title}</h3>
            <div className="mt-5 h-px w-12 bg-[#b89b62]" />
            <p className="mt-5 whitespace-pre-line text-sm leading-7 text-neutral-600">{block.text}</p>
            {block.bullets.length > 0 && (
              <ul className="mt-5 space-y-2.5">
                {block.bullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2.5 text-sm text-neutral-700">
                    <span className="mt-0.5 grid h-5 w-5 place-items-center rounded-full bg-[#f3ecdf] text-[#8a6b34]"><Tick className="h-3 w-3" /></span>{bullet}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      );

    case "highlights":
      return (
        <div className="mx-auto max-w-6xl">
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

    case "image":
      return (
        <figure className="mx-auto max-w-6xl">
          <div className="overflow-hidden rounded-2xl bg-[#eeeae2]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sizedImage(block.imageUrl, 1600) ?? block.imageUrl} alt={block.caption || productTitle} loading="lazy" className="max-h-[80vh] w-full object-cover" />
          </div>
          {block.caption && <figcaption className="mt-4 text-center font-serif text-lg italic text-neutral-600">{block.caption}</figcaption>}
        </figure>
      );

    case "story":
      return (
        <div className="mx-auto max-w-3xl text-center">
          {block.title && <h3 className="font-serif text-2xl sm:text-3xl">{block.title}</h3>}
          <p className="mt-5 whitespace-pre-line font-serif text-lg leading-8 text-neutral-700 sm:text-xl sm:leading-9">“{block.text}”</p>
        </div>
      );

    case "videos":
      return <VideoReel title={block.title || "See it in action"} urls={block.urls} productTitle={productTitle} />;

    case "comparison":
      return (
        <div className="mx-auto max-w-5xl rounded-3xl bg-[#f7f5f1] px-4 py-10 sm:px-10 sm:py-14">
          <h3 className="text-center font-serif text-3xl sm:text-4xl">{block.title || "Not all are made the same"}</h3>
          <div className="mt-8 sm:mt-10">
            <table className="w-full table-fixed border-separate border-spacing-0 text-xs sm:text-sm">
              <thead>
                <tr>
                  <th className="w-[30%] sm:w-1/4" />
                  <th className="rounded-t-2xl bg-gradient-to-b from-[#efe3cb] to-[#e8d6b3] px-2 py-3 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#5b4420] sm:px-4 sm:py-4 sm:text-[10px] sm:tracking-[0.2em]">{block.ourLabel}</th>
                  <th className="px-2 py-3 text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-500 sm:px-4 sm:py-4 sm:text-[10px] sm:tracking-[0.2em]">{block.otherLabel}</th>
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, i) => (
                  <tr key={row.label + i}>
                    <th scope="row" className="hyphens-auto break-words border-t border-neutral-200 py-3 pr-2 text-left text-[9px] font-semibold uppercase tracking-[0.06em] text-neutral-700 sm:py-4 sm:pr-4 sm:text-[10px] sm:tracking-[0.16em]">{row.label}</th>
                    <td className={`bg-gradient-to-b from-[#efe3cb] to-[#e8d6b3] px-2 py-3 text-neutral-900 sm:px-4 sm:py-4 ${i === block.rows.length - 1 ? "rounded-b-2xl" : ""}`}>
                      <span className="flex items-start gap-1.5 break-words sm:gap-2"><Tick className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7a5c2a] sm:h-4 sm:w-4" /><span className="min-w-0">{row.ours}</span></span>
                    </td>
                    <td className="border-t border-neutral-200 px-2 py-3 text-neutral-600 sm:px-4 sm:py-4">
                      <span className="flex items-start gap-1.5 break-words sm:gap-2"><Cross className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-400 sm:h-4 sm:w-4" /><span className="min-w-0">{row.theirs}</span></span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "steps":
      return (
        <div className="mx-auto grid max-w-6xl gap-10 rounded-3xl bg-[#eef1ea] px-6 py-12 sm:px-12 md:grid-cols-[1fr_1.2fr] md:py-16">
          <div>
            {block.eyebrow && <p className="text-[10px] uppercase tracking-[0.28em] text-neutral-600">{block.eyebrow}</p>}
            <h3 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">{block.title || "How to care for it"}</h3>
            {block.intro && <p className="mt-4 text-sm leading-7 text-neutral-600">{block.intro}</p>}
          </div>
          <ol className="divide-y divide-neutral-300/70">
            {block.items.map((item, i) => (
              <li key={item.title + i} className="flex gap-5 py-5 first:pt-0 last:pb-0">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-neutral-400/70 text-xs tabular-nums text-neutral-700">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <p className="font-serif text-xl">{item.title}</p>
                  {item.text && <p className="mt-1.5 text-sm leading-6 text-neutral-600">{item.text}</p>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      );

    case "faq":
      return (
        <div className="mx-auto grid max-w-6xl gap-8 md:grid-cols-[1fr_2fr]">
          <h3 className="font-serif text-3xl sm:text-4xl">{block.title || "Quick answers"}</h3>
          <div className="divide-y divide-neutral-200 border-y border-neutral-200">
            {block.items.map((item, i) => (
              <details key={item.q + i} className="group/faq">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-xs font-semibold uppercase tracking-[0.14em] text-neutral-900 [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden="true" className="text-lg font-light text-neutral-500 transition-transform duration-300 group-open/faq:rotate-45">+</span>
                </summary>
                <p className="whitespace-pre-line pb-5 text-sm leading-7 text-neutral-600">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      );

    case "cta":
      return (
        <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-r from-[#f1e9dc] via-[#ecdcc2] to-[#e7d2b0] px-6 py-14 text-center sm:py-20">
          {block.eyebrow && <p className="text-[10px] uppercase tracking-[0.3em] text-[#6f5426]">{block.eyebrow}</p>}
          <h3 className="mx-auto mt-3 max-w-2xl font-serif text-3xl leading-tight sm:text-5xl">{block.title}</h3>
          {block.text && <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-neutral-700">{block.text}</p>}
          <a href="#buy-box" className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#090909] px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-[#8a6b34]">
            {block.buttonLabel} <span aria-hidden="true">↗</span>
          </a>
        </div>
      );
  }
}
