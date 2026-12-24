"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import AddToBagAnimation, { type FlightStart } from "@/components/shop/AddToBagAnimation";
import { useRouter } from "next/navigation";
import { formatPrice as formatINR } from "@/lib/money";

type Variant = {
  id: string;
  sku: string;
  size: string | null;
  colorName: string | null;
  colorHex: string | null;
  price: string | null;
  compareAtPrice?: string | null;
  stock: number;
};

export function ProductPurchase({
  variants,
  basePrice,
  imageUrl = null,
  title = "",
  initialColor = null,
  sizeStyle = "buttons",
  sizeTitle = null,
  preview = false,
}: {
  variants: Variant[];
  basePrice: string;
  /** Main product photo, used for the add-to-bag animation. */
  imageUrl?: string | null;
  title?: string;
  initialColor?: string | null;
  /** "cards": sizes shown as price cards (packs such as "Set of 2"), chosen in the product form. */
  sizeStyle?: "buttons" | "cards";
  sizeTitle?: string | null;
  /** Live preview in the product form: everything works except adding to the bag. */
  preview?: boolean;
}) {
  const router = useRouter();
  // After a successful add, the photo flies into the header bag; the shopper stays on this page.
  const [celebrate, setCelebrate] = useState<{ start: FlightStart | null; quantity: number } | false>(false);
  const flightDone = useCallback(() => { setCelebrate(false); router.refresh(); }, [router]);

  const availableVariants = variants.filter((variant) => variant.stock > 0);
  // A colour chosen on a product card (?color=…) is selected first when it is in stock.
  const wanted = initialColor?.trim().toLowerCase();
  const initial = (wanted && availableVariants.find((variant) => variant.colorName?.toLowerCase() === wanted)) || availableVariants[0];

  const [selectedSize, setSelectedSize] = useState(initial?.size ?? "");
  const [selectedColor, setSelectedColor] = useState(initial?.colorName ?? "");
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const sizes = sortSizes([...new Set(variants.map((v) => v.size).filter((v): v is string => Boolean(v)))]);
  const colors = [...new Set(variants.map((v) => v.colorName).filter((v): v is string => Boolean(v)))];

  const selected = useMemo(() => {
    return availableVariants.find((variant) =>
      (!sizes.length || variant.size === selectedSize) &&
      (!colors.length || variant.colorName === selectedColor)
    );
  }, [availableVariants, sizes.length, colors.length, selectedSize, selectedColor]);

  const available = selected?.stock ?? 0;

  // Floating buy bar. Desktop: appears once the main button has scrolled above the screen.
  // Phone: shown whenever the main button is off screen, and steps aside while it is visible.
  const mainButton = useRef<HTMLButtonElement>(null);
  const [mainButtonState, setMainButtonState] = useState({ visible: true, above: false });
  useEffect(() => {
    const node = mainButton.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setMainButtonState({ visible: entry.isIntersecting, above: !entry.isIntersecting && entry.boundingClientRect.top < 0 });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // The floating bars are rendered straight into <body>: inside the page they would sit in the buy box's
  // layer (sticky, animated) and slide under the product cards and the footer further down.
  const [canPortal, setCanPortal] = useState(false);
  useEffect(() => { setCanPortal(true); }, []);
  const showBar = mainButtonState.above;
  const showMobileBar = !mainButtonState.visible;
  // The chat button sits bottom-right; it moves up while a floating bar is on screen (see globals.css).
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.productBar = [showBar ? "desktop" : "", showMobileBar ? "mobile" : ""].filter(Boolean).join(" ") || "none";
    return () => { delete root.dataset.productBar; };
  }, [showBar, showMobileBar]);
  const price = selected?.price ? Number(selected.price) : Number(basePrice);
  const wasPrice = selected?.compareAtPrice ? Number(selected.compareAtPrice) : null;
  const choice = [selected?.size, selected?.colorName].filter(Boolean).join(" · ");
  function chooseOption() {
    document.getElementById("buy-box")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function sizeAvailable(size: string) {
    return variants.some((variant) =>
      variant.size === size &&
      variant.stock > 0 &&
      (!colors.length || variant.colorName === selectedColor)
    );
  }

  function colorAvailable(color: string) {
    return variants.some((variant) =>
      variant.colorName === color &&
      variant.stock > 0 &&
      (!sizes.length || variant.size === selectedSize)
    );
  }

  async function addToCart(event?: React.MouseEvent<HTMLButtonElement>) {
    // The flight starts from the product's own photo when it is on screen, otherwise from the button.
    const photo = document.querySelector<HTMLElement>("[data-product-main-image]")?.getBoundingClientRect();
    const button = event?.currentTarget.getBoundingClientRect();
    const visibleTop = photo ? Math.max(photo.top, 72) : 0;
    const visibleHeight = photo ? Math.min(photo.bottom, window.innerHeight) - visibleTop : 0;
    let origin: FlightStart | null = button ? { left: button.left + button.width / 2 - 70, top: button.top - 175, width: 140, height: 175 } : null;
    if (photo && photo.width > 0 && visibleHeight > 120) {
      // Start from the part of the photo that is on screen, so the whole flight can be seen.
      const height = Math.min(photo.height, visibleHeight);
      const width = Math.min(photo.width, height * 0.8);
      origin = { left: photo.left + (photo.width - width) / 2, top: visibleTop, width, height };
    }
    if (!selected || available < 1) {
      setMessage("Please select an available size and colour combination.");
      return;
    }
    if (preview) {
      setMessage("Preview: on the live page this button adds the item to the bag.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: selected.id, quantity }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Unable to add this item.");
        return;
      }

      setMessage("Added to your bag successfully.");
      setCelebrate({ start: origin, quantity });
    } catch {
      setMessage("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (variants.length === 0) {
    return (
      <p className="border border-black/10 bg-white p-4 text-sm text-[#777]">
        This product is currently unavailable.
      </p>
    );
  }

  return (
    <>
    <div className="space-y-5">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-[#777]">Price</p>
        <p className="mt-2 text-2xl">{formatINR(price)}</p>
      </div>

      {sizes.length > 0 && sizeStyle === "cards" && (
        <div role="radiogroup" aria-label={sizeTitle || "Choose an option"}>
          <p className="mb-3 text-xs uppercase tracking-[0.18em]">{sizeTitle || "Choose an option"}</p>
          <div className="space-y-2.5">
            {sizes.map((size) => {
              const option = variants.find((variant) => variant.size === size && (!colors.length || variant.colorName === selectedColor)) ?? variants.find((variant) => variant.size === size);
              const optionPrice = option?.price ? Number(option.price) : Number(basePrice);
              const was = option?.compareAtPrice ? Number(option.compareAtPrice) : null;
              const chosen = selectedSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  disabled={!sizeAvailable(size)}
                  onClick={() => { setSelectedSize(size); setQuantity(1); setMessage(""); }}
                  className={`flex w-full items-center gap-4 rounded-xl border px-4 py-3.5 text-left transition ${chosen ? "border-[#5C5C5C] bg-[#F6F6F6] shadow-[0_8px_20px_-14px_rgba(95,95,95,.6)]" : "border-black/12 hover:border-black/30"} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${chosen ? "border-[#6E6E6E]" : "border-black/25"}`}>
                    {chosen && <span className="h-2.5 w-2.5 rounded-full bg-[#6E6E6E]" />}
                  </span>
                  <span className="flex-1 text-sm text-neutral-900">{size}</span>
                  <span className="text-right">
                    <span className="block text-sm font-medium tabular-nums">{formatINR(optionPrice)}</span>
                    {was !== null && was > optionPrice && <span className="block text-xs text-neutral-400 line-through tabular-nums">{formatINR(was)}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {sizes.length > 0 && sizeStyle !== "cards" && (
        <div>
          <p className="mb-3 text-xs uppercase tracking-[0.18em]">Select size</p>
          <div className="flex flex-wrap gap-2">
            {sizes.map((size) => (
              <button
                key={size}
                type="button"
                disabled={!sizeAvailable(size)}
                onClick={() => {
                  setSelectedSize(size);
                  setQuantity(1);
                  setMessage("");
                }}
                className={`min-w-12 rounded-full border px-4 py-3 text-xs transition ${
                  selectedSize === size
                    ? "border-[#5C5C5C] bg-onyx text-white"
                    : "border-black/15"
                } disabled:cursor-not-allowed disabled:opacity-30`}
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      )}

      {colors.length > 0 && (
        <div>
          <p className="mb-3 text-xs uppercase tracking-[0.18em]">Select colour</p>
          <div className="flex flex-wrap gap-2">
            {colors.map((color) => {
              const variant = variants.find((v) => v.colorName === color && v.colorHex);
              return (
                <button
                  key={color}
                  type="button"
                  disabled={!colorAvailable(color)}
                  onClick={() => {
                    setSelectedColor(color);
                    setQuantity(1);
                    setMessage("");
                  }}
                  className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs ${
                    selectedColor === color
                      ? "border-[#5C5C5C] bg-onyx text-white"
                      : "border-black/15"
                  } disabled:cursor-not-allowed disabled:opacity-30`}
                >
                  {variant?.colorHex && (
                    <span
                      className="h-4 w-4 rounded-full border border-black/20"
                      style={{ backgroundColor: variant.colorHex }}
                    />
                  )}
                  {color}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selected && <p className="text-xs text-[#777]">SKU: {selected.sku}</p>}
      {selected ? (
        <p className="text-xs text-[#777]">{available} available</p>
      ) : (
        <p className="text-xs text-red-700">
          This size and colour combination is unavailable.
        </p>
      )}

      <div className="flex items-center gap-4">
        <label htmlFor="product-quantity" className="text-xs uppercase tracking-wider">
          Qty
        </label>
        <select
          id="product-quantity"
          value={quantity}
          disabled={!selected}
          onChange={(event) => setQuantity(Number(event.target.value))}
          className="rounded-full border border-black/15 bg-white px-4 py-3 text-sm"
        >
          {Array.from({ length: Math.min(10, available) }, (_, index) => index + 1).map((number) => (
            <option key={number} value={number}>{number}</option>
          ))}
        </select>
      </div>

      <button
        ref={mainButton}
        type="button"
        disabled={busy || !selected || available < 1}
        onClick={(event) => void addToCart(event)}
        className="jeeva-gold-sweep relative w-full overflow-hidden rounded-full bg-onyx px-6 py-4 text-xs uppercase tracking-[0.22em] text-[#F0F0F0] shadow-[0_18px_40px_-24px_rgba(13,12,10,.9)] transition duration-500 hover:shadow-[0_22px_44px_-18px_rgba(126,126,126,.75)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span className="relative z-10 inline-flex items-center justify-center gap-3"><BagIcon className="h-4 w-4 text-[#BFBFBF]" />{busy ? "Adding..." : "Add to bag"}</span>
      </button>

      {message && (
        <p aria-live="polite" className="text-sm text-[#636363]">{message}</p>
      )}
    </div>
    {canPortal && createPortal(<>
    {/* Desktop: floating capsule, centred above the page. */}
    <div aria-hidden={!showBar} className="pointer-events-none fixed inset-x-0 bottom-5 z-[45] hidden justify-center px-6 md:flex">
      <div className={`jeeva-buybar pointer-events-auto relative flex w-full max-w-3xl items-center gap-4 overflow-hidden rounded-full border border-[#BFBFBF]/35 bg-onyx/90 p-2 text-[#F0F0F0] shadow-[0_32px_64px_-24px_rgba(0,0,0,.7),inset_0_1px_0_rgba(255,255,255,.06)] backdrop-blur-xl transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${showBar ? "translate-y-0 opacity-100" : "translate-y-[160%] opacity-0"}`}>
        <span aria-hidden="true" className="jeeva-buybar-shine" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {imageUrl ? <img src={imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-[#BFBFBF]/50" /> : <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#1a1a1a] font-serif text-lg text-[#BFBFBF] ring-1 ring-[#BFBFBF]/40">J</span>}
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-[17px] leading-tight">{title}</p>
          <p className="mt-0.5 truncate text-[10px] uppercase tracking-[0.2em] text-[#BFBFBF]/85">{choice || "Choose your option"}</p>
        </div>
        <div className="shrink-0 text-right leading-tight">
          <p className="text-lg tabular-nums">{formatINR(price)}</p>
          {wasPrice !== null && wasPrice > price && <p className="text-[11px] tabular-nums text-[#F0F0F0]/45 line-through">{formatINR(wasPrice)}</p>}
        </div>
        <button
          type="button"
          tabIndex={showBar ? 0 : -1}
          disabled={busy || (available < 1 && Boolean(selected))}
          onClick={(event) => { if (!selected) { chooseOption(); return; } void addToCart(event); }}
          className="jeeva-gold-button inline-flex shrink-0 items-center gap-2.5 rounded-full px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#15110a] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <BagIcon className="h-4 w-4" />
          {busy ? "Adding..." : !selected ? "Choose option" : available < 1 ? "Sold out" : "Add to bag"}
        </button>
      </div>
    </div>
    {/* Phone: floating card above the bottom edge. */}
    <div aria-hidden={!showMobileBar} className="pointer-events-none fixed inset-x-3 z-[45] md:hidden" style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
      <div className={`jeeva-buybar pointer-events-auto relative flex items-center gap-3 overflow-hidden rounded-2xl border border-[#BFBFBF]/35 bg-onyx/92 p-2 pl-4 text-[#F0F0F0] shadow-[0_24px_50px_-18px_rgba(0,0,0,.75),inset_0_1px_0_rgba(255,255,255,.06)] backdrop-blur-xl transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${showMobileBar ? "translate-y-0 opacity-100" : "translate-y-[150%] opacity-0"}`}>
        <span aria-hidden="true" className="jeeva-buybar-shine" />
        <div className="min-w-0 shrink-0 leading-tight">
          <p className="max-w-[9.5rem] truncate text-[9px] uppercase tracking-[0.2em] text-[#BFBFBF]/85">{choice || "Price"}</p>
          <p className="mt-0.5 text-lg tabular-nums">{formatINR(price)}{wasPrice !== null && wasPrice > price && <span className="ml-1.5 text-[11px] text-[#F0F0F0]/45 line-through">{formatINR(wasPrice)}</span>}</p>
        </div>
        <button
          type="button"
          tabIndex={showMobileBar ? 0 : -1}
          disabled={busy || (available < 1 && Boolean(selected))}
          onClick={(event) => { if (!selected) { chooseOption(); return; } void addToCart(event); }}
          className="jeeva-gold-button inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#15110a] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <BagIcon className="h-4 w-4" />
          {busy ? "Adding..." : !selected ? "Choose size" : available < 1 ? "Sold out" : "Add to bag"}
        </button>
      </div>
    </div>
    </>, document.body)}
    {celebrate !== false && <AddToBagAnimation imageUrl={imageUrl} start={celebrate.start} quantity={celebrate.quantity} onDone={flightDone} />}
    </>
  );
}

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "XXXL", "3XL", "4XL", "5XL", "FREE SIZE", "FREE"];

/** Letter sizes in wearing order (XS, S, M, L, XL...), then number sizes low to high, then anything else as entered. */
function sortSizes(list: string[]) {
  const rank = (size: string) => {
    const key = size.trim().toUpperCase();
    const letter = SIZE_ORDER.indexOf(key);
    if (letter >= 0) return letter;
    const number = Number.parseFloat(key);
    return Number.isFinite(number) ? 100 + number : 10_000;
  };
  return list.map((size, index) => ({ size, index, rank: rank(size) })).sort((a, b) => a.rank - b.rank || a.index - b.index).map((item) => item.size);
}

function BagIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M6 7h12l1 13H5L6 7Z" />
      <path d="M9 9V6a3 3 0 0 1 6 0v3" />
    </svg>
  );
}
