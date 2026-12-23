"use client";

import { useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { sizedImage } from "@/lib/media-paths";
import { useCardColor } from "@/components/shop/CardColors";

/**
 * The photos inside a product card. With several photos: swipe sideways on a phone, or use the arrows
 * that appear on hover on a computer; dots show which photo is on screen. Only the photo on screen and
 * the next one are loaded. The gentle zoom on hover comes from the card's CSS (.jeeva-luxury-card).
 * Lives inside the card's link: a swipe or an arrow tap changes the photo instead of opening the product.
 */
type GalleryProps = { images: string[]; title: string; imageClassName?: string; dots?: "center" | "right" };

/** Card photos; when a colour swatch is pointed at or chosen, that colour's photos show instead. */
export default function CardImages(props: GalleryProps) {
  const color = useCardColor();
  const images = color.images ?? props.images;
  return <Gallery key={color.images ? color.name ?? "" : ""} {...props} images={images} fade={Boolean(color.images)} />;
}

function Gallery({ images, title, imageClassName = "", dots = "center", fade = false }: GalleryProps & { fade?: boolean }) {
  const count = images.length;
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(1); // photos allowed to load: the one on screen and the next
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  const show = (next: number) => {
    const target = Math.max(0, Math.min(count - 1, next));
    setIndex(target);
    setReady((loaded) => Math.max(loaded, Math.min(count, target + 2)));
  };
  const preloadNext = () => setReady((loaded) => Math.max(loaded, Math.min(count, 2)));

  const photo = (src: string, i: number) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={sizedImage(src) ?? src}
      alt={i === 0 ? title : `${title}, photo ${i + 1}`}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={`h-full w-full object-cover ${fade ? "jeeva-card-fade" : ""} ${imageClassName}`}
    />
  );

  if (count <= 1) return images[0] ? photo(images[0], 0) : null;

  const arrow = (direction: -1 | 1) => (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    show(index + direction);
  };

  // Touch swipe: follow the finger sideways; vertical moves still scroll the page (touch-action: pan-y).
  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse") return;
    start.current = { x: event.clientX, y: event.clientY };
    swiped.current = false;
    preloadNext();
  };
  const onPointerMove = (event: PointerEvent) => {
    const from = start.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(event.clientY - from.y)) {
      const atEdge = (dx > 0 && index === 0) || (dx < 0 && index === count - 1);
      setDrag(atEdge ? dx / 3 : dx);
    }
  };
  const onPointerUp = (event: PointerEvent) => {
    const from = start.current;
    start.current = null;
    setDrag(0);
    if (!from) return;
    const dx = event.clientX - from.x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(event.clientY - from.y)) {
      swiped.current = true;
      show(index + (dx < 0 ? 1 : -1));
    }
  };
  const cancel = () => { start.current = null; setDrag(0); };
  const onClickCapture = (event: MouseEvent) => {
    if (!swiped.current) return;
    event.preventDefault();
    event.stopPropagation();
    swiped.current = false;
  };

  const arrowClass = "absolute top-1/2 z-[2] grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-[#171717] shadow-[0_6px_16px_-8px_rgba(0,0,0,.5)] opacity-0 backdrop-blur transition duration-300 hover:bg-white group-hover:opacity-100 [@media(hover:none)]:hidden";

  return (
    <div
      className="absolute inset-0"
      style={{ touchAction: "pan-y" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancel}
      onClickCapture={onClickCapture}
      onMouseEnter={preloadNext}
    >
      <div
        className="flex h-full"
        style={{
          transform: `translate3d(calc(${-index * 100}% + ${drag}px), 0, 0)`,
          transition: drag ? "none" : "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {images.map((src, i) => (
          <div key={src + i} className="h-full w-full shrink-0 overflow-hidden" aria-hidden={i !== index}>
            {i < ready ? photo(src, i) : null}
          </div>
        ))}
      </div>

      {index > 0 && (
        <span aria-hidden="true" onClick={arrow(-1)} className={`${arrowClass} left-2`}>
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      )}
      {index < count - 1 && (
        <span aria-hidden="true" onClick={arrow(1)} className={`${arrowClass} right-2`}>
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      )}

      <span aria-hidden="true" className={`pointer-events-none absolute bottom-3 z-[2] flex gap-1.5 ${dots === "right" ? "right-3" : "inset-x-0 justify-center"}`}>
        {images.map((src, i) => (
          <span key={src + i} className={`h-1.5 rounded-full shadow-[0_0_4px_rgba(0,0,0,.35)] transition-all duration-300 ${i === index ? "w-4 bg-white" : "w-1.5 bg-white/60"}`} />
        ))}
      </span>
    </div>
  );
}
