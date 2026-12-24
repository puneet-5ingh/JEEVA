"use client";

import { sizedImage } from "@/lib/media-paths";
import { useCardColor } from "@/components/shop/CardColors";

/**
 * Card photo: on a computer the photo zooms 1.5% in 0.25 s and the second photo shows instantly on hover;
 * on a phone (no hover) the first photo simply stays. A colour swatch shows that colour's photos.
 */
export default function CardPhoto({ images, title }: { images: string[]; title: string }) {
  const color = useCardColor();
  const list = color.images?.length ? color.images : images;
  const [first, second] = list;
  if (!first) return null;
  const cls = "absolute inset-0 h-full w-full object-cover transition-transform duration-[250ms] ease-out [@media(hover:hover)]:group-hover:scale-[1.015]";
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sizedImage(first) ?? first} alt={title} loading="lazy" decoding="async" draggable={false} className={cls} />
      {second && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={sizedImage(second) ?? second} alt="" aria-hidden="true" loading="lazy" decoding="async" draggable={false} className={`${cls} hidden opacity-0 [@media(hover:hover)]:block [@media(hover:hover)]:group-hover:opacity-100`} />
      )}
    </>
  );
}
