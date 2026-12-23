"use client";

import { useCallback, useMemo, useState } from "react";
import AddToBagAnimation, { type FlightStart } from "@/components/shop/AddToBagAnimation";
import { useRouter } from "next/navigation";
import { formatINR } from "@/lib/money";

type Variant = {
  id: string;
  sku: string;
  size: string | null;
  colorName: string | null;
  colorHex: string | null;
  price: string | null;
  stock: number;
};

export function ProductPurchase({
  variants,
  basePrice,
  imageUrl = null,
  title = "",
  initialColor = null,
}: {
  variants: Variant[];
  basePrice: string;
  /** Main product photo, used for the add-to-bag animation. */
  imageUrl?: string | null;
  title?: string;
  initialColor?: string | null;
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

  const sizes = [...new Set(variants.map((v) => v.size).filter((v): v is string => Boolean(v)))];
  const colors = [...new Set(variants.map((v) => v.colorName).filter((v): v is string => Boolean(v)))];

  const selected = useMemo(() => {
    return availableVariants.find((variant) =>
      (!sizes.length || variant.size === selectedSize) &&
      (!colors.length || variant.colorName === selectedColor)
    );
  }, [availableVariants, sizes.length, colors.length, selectedSize, selectedColor]);

  const available = selected?.stock ?? 0;
  const price = selected?.price ? Number(selected.price) : Number(basePrice);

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

      {sizes.length > 0 && (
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
                className={`min-w-12 border px-4 py-3 text-xs transition ${
                  selectedSize === size
                    ? "border-[#B58E4F] bg-[#090909] text-white"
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
                  className={`flex items-center gap-2 border px-3 py-2 text-xs ${
                    selectedColor === color
                      ? "border-[#B58E4F] bg-[#090909] text-white"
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
          className="border border-black/15 bg-white px-4 py-3 text-sm"
        >
          {Array.from({ length: Math.min(10, available) }, (_, index) => index + 1).map((number) => (
            <option key={number} value={number}>{number}</option>
          ))}
        </select>
      </div>

      <button
        type="button"
        disabled={busy || !selected || available < 1}
        onClick={(event) => void addToCart(event)}
        className="w-full bg-[#090909] px-6 py-4 text-xs uppercase tracking-[0.2em] text-white transition hover:bg-[#A17A3F] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {busy ? "Adding..." : "Add to bag"}
      </button>

      {message && (
        <p aria-live="polite" className="text-sm text-[#80602D]">{message}</p>
      )}
    </div>
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/95 px-4 pt-3 backdrop-blur md:hidden" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
      <div className="flex items-center gap-4">
        <div className="min-w-0 shrink-0">
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#777]">Price</p>
          <p className="text-lg tabular-nums">{formatINR(price)}</p>
        </div>
        <button
          type="button"
          disabled={busy || !selected || available < 1}
          onClick={(event) => void addToCart(event)}
          className="flex-1 bg-[#090909] px-5 py-3.5 text-xs uppercase tracking-[0.18em] text-white transition hover:bg-[#A17A3F] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? "Adding..." : !selected ? "Select size & colour" : available < 1 ? "Sold out" : "Add to bag"}
        </button>
      </div>
    </div>
    <div aria-hidden="true" className="h-24 md:hidden" />
    {celebrate !== false && <AddToBagAnimation imageUrl={imageUrl} start={celebrate.start} quantity={celebrate.quantity} onDone={flightDone} />}
    </>
  );
}
