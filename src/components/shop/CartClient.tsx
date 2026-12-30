"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { sizedImage } from "@/lib/media-paths";

type CartItem = {
  id: string;
  variantId: string;
  quantity: number;
  stock: number;
  title: string;
  slug: string;
  image: string | null;
  size: string | null;
  colorName: string | null;
  colorHex: string | null;
  price: number | string;
  lineTotal: number | string;
  originalPrice?: number | null;
  dealName?: string | null;
  offerTitle?: string | null;
  available?: boolean;
  availabilityMessage?: string | null;
  seller?: { id: string; name: string } | null;
};

/** Items grouped by who ships them: one parcel per seller (JEEVA's own stock is one more parcel). */
function parcelsOf(items: CartItem[]) {
  const groups = new Map<string, { key: string; name: string; href: string | null; items: CartItem[] }>();
  for (const item of items) {
    const key = item.seller?.id ?? "jeeva";
    if (!groups.has(key)) groups.set(key, { key, name: item.seller?.name ?? "JEEVA store", href: item.seller ? `/sellers/${item.seller.id}` : null, items: [] });
    groups.get(key)!.items.push(item);
  }
  return [...groups.values()];
}

type CartData = {
  items: CartItem[];
  savedItems?: CartItem[];
  subtotal: number | string;
  itemCount: number;
  unavailableCount?: number;
  checkoutReady?: boolean;
  freeShipping?: boolean;
};

const formatINR = (value: number | string) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));

async function readError(response: Response) {
  try {
    const data = await response.json();
    return data.error || data.message || "Something went wrong.";
  } catch {
    return "Something went wrong. Please try again.";
  }
}

export default function CartClient() {
  const [cart, setCart] = useState<CartData>({
    items: [],
    savedItems: [],
    subtotal: 0,
    itemCount: 0,
    unavailableCount: 0,
    checkoutReady: false,
  });
  const [loading, setLoading] = useState(true);
  const [busyVariant, setBusyVariant] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadCart = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/cart/items", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as CartData;
      setCart({
        items: Array.isArray(data.items) ? data.items : [],
        savedItems: Array.isArray(data.savedItems) ? data.savedItems : [],
        subtotal: data.subtotal ?? 0,
        itemCount: data.itemCount ?? 0,
        unavailableCount: data.unavailableCount ?? 0,
        checkoutReady: Boolean(data.checkoutReady),
        freeShipping: Boolean(data.freeShipping),
      });
      // Keep the header bag count in step with the bag page.
      window.dispatchEvent(new CustomEvent("jeeva:cart-updated", { detail: { count: data.itemCount ?? 0 } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load your bag.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCart();
  }, [loadCart]);

  // Optimistic UI: the bag changes on screen at once; if the server refuses, the previous bag comes back.
  function applyOptimistic(change: (items: CartItem[], saved: CartItem[]) => { items: CartItem[]; saved: CartItem[] }) {
    const snapshot = cart;
    const next = change(cart.items, cart.savedItems ?? []);
    const subtotal = next.items.reduce((sum, row) => sum + Number(row.price) * row.quantity, 0);
    const itemCount = next.items.reduce((sum, row) => sum + row.quantity, 0);
    setCart({ ...cart, items: next.items, savedItems: next.saved, subtotal, itemCount });
    window.dispatchEvent(new CustomEvent("jeeva:cart-updated", { detail: { count: itemCount } }));
    return () => {
      setCart(snapshot);
      window.dispatchEvent(new CustomEvent("jeeva:cart-updated", { detail: { count: snapshot.itemCount } }));
    };
  }

  async function updateQuantity(item: CartItem, nextQuantity: number) {
    if (busyVariant || nextQuantity < 1 || nextQuantity > Math.min(item.stock, 10)) return;
    setBusyVariant(item.variantId);
    setError("");
    setNotice("");
    const rollback = applyOptimistic((items, saved) => ({
      items: items.map((row) => (row.variantId === item.variantId ? { ...row, quantity: nextQuantity, lineTotal: Number(row.price) * nextQuantity } : row)),
      saved,
    }));
    try {
      const response = await fetch("/api/cart/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: item.variantId, quantity: nextQuantity }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setNotice("Bag quantity updated.");
      void loadCart();
    } catch (err) {
      rollback();
      setError(err instanceof Error ? err.message : "Could not update quantity.");
      await loadCart();
    } finally {
      setBusyVariant(null);
    }
  }

  async function removeItem(item: CartItem) {
    if (busyVariant || clearing) return;
    setBusyVariant(item.variantId);
    setError("");
    setNotice("");
    const rollback = applyOptimistic((items, saved) => ({ items: items.filter((row) => row.variantId !== item.variantId), saved: saved.filter((row) => row.variantId !== item.variantId) }));
    try {
      const response = await fetch("/api/cart/items", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: item.variantId }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setNotice("Item removed from your bag.");
      void loadCart();
    } catch (err) {
      rollback();
      setError(err instanceof Error ? err.message : "Could not remove this item.");
    } finally {
      setBusyVariant(null);
    }
  }

  async function updateSaved(item: CartItem, savedForLater: boolean) {
    if (busyVariant || clearing) return;
    setBusyVariant(item.variantId);
    setError("");
    setNotice("");
    const rollback = applyOptimistic((items, saved) => {
      const without = (rows: CartItem[]) => rows.filter((row) => row.variantId !== item.variantId);
      return savedForLater ? { items: without(items), saved: [item, ...without(saved)] } : { items: [...without(items), item], saved: without(saved) };
    });
    try {
      const response = await fetch("/api/cart/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: item.variantId, savedForLater }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setNotice(savedForLater ? "Saved for later." : "Item moved to your bag.");
      void loadCart();
    } catch (err) {
      rollback();
      setError(err instanceof Error ? err.message : "Could not update this item.");
    } finally {
      setBusyVariant(null);
    }
  }

  async function clearBag() {
    if (clearing || busyVariant || cart.items.length === 0) return;
    if (!window.confirm("Remove all items from your shopping bag? Saved items will remain.")) return;
    setClearing(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/cart/items", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clear: true }),
      });
      if (!response.ok) throw new Error(await readError(response));
      await loadCart();
      setNotice("Your shopping bag has been cleared.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear your bag.");
    } finally {
      setClearing(false);
    }
  }

  const itemCountLabel = useMemo(
    () => `${cart.items.length} ${cart.items.length === 1 ? "item" : "items"}`,
    [cart.items.length],
  );

  if (loading) {
    return (
      <main className="min-h-[65vh] bg-ivory px-4 py-24 text-neutral-900">
        <div className="mx-auto max-w-6xl animate-pulse">
          <div className="h-3 w-28 bg-neutral-200" />
          <div className="mt-5 h-12 w-72 max-w-full bg-neutral-200" />
          <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_340px]">
            <div className="space-y-5">{[1, 2].map((n) => <div key={n} className="flex gap-5 border-b border-neutral-200 pb-6"><div className="aspect-[4/5] w-28 bg-neutral-200 sm:w-36" /><div className="flex-1 space-y-4"><div className="h-4 w-2/3 bg-neutral-200" /><div className="h-3 w-1/3 bg-neutral-200" /><div className="h-8 w-28 bg-neutral-200" /></div></div>)}</div>
            <div className="h-64 bg-neutral-100" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-ivory px-4 py-8 text-neutral-900 sm:px-6 sm:py-12 lg:px-8">
      <div className="mx-auto max-w-[1320px]">
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-neutral-200 pb-7 sm:pb-9">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[#9A7B46]">JEEVA · The art of choosing well</p>
            <h1 className="mt-3 font-serif text-4xl sm:text-5xl lg:text-6xl">Your shopping bag<span className="text-[#9A7B46]">.</span></h1>
            <p className="mt-3 text-sm text-neutral-500">{itemCountLabel} in your bag · Your selections are saved for this visit.</p>
          </div>
          <Link href="/categories" className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-600 underline decoration-[#8F887E] underline-offset-8 transition hover:text-[#9A7B46]">Continue discovering ↗</Link>
        </div>

        <div className="mt-6 grid grid-cols-3 border border-neutral-200 bg-white/70 text-center">
          <div className="border-r border-neutral-200 bg-[#090909] px-2 py-3 text-white"><span className="block text-[9px] uppercase tracking-[0.18em] text-[#D9BD8D]">01</span><span className="mt-1 block text-[10px] font-semibold uppercase tracking-wider">Bag</span></div>
          <div className="border-r border-neutral-200 px-2 py-3"><span className="block text-[9px] uppercase tracking-[0.18em] text-neutral-400">02</span><span className="mt-1 block text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Delivery</span></div>
          <div className="px-2 py-3"><span className="block text-[9px] uppercase tracking-[0.18em] text-neutral-400">03</span><span className="mt-1 block text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Payment</span></div>
        </div>

        {error && <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-alert/40 bg-alert-soft px-4 py-3 text-sm text-alert"><span>{error}</span><button type="button" onClick={() => { setLoading(true); void loadCart(); }} className="text-xs font-semibold underline underline-offset-4">Try again</button></div>}
        {notice && <p role="status" className="mt-4 border border-ok/40 bg-ok-soft px-4 py-3 text-xs text-ok">{notice}</p>}

        {cart.items.length === 0 ? (
          <section className="my-12 border border-neutral-200 bg-white px-5 py-16 text-center sm:my-16 sm:py-24">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F1EEE5] text-2xl text-[#9A7B46]">♡</div>
            <p className="mt-7 text-[10px] font-semibold uppercase tracking-[0.25em] text-[#9A7B46]">A little room for something special</p>
            <h2 className="mt-3 font-serif text-3xl sm:text-4xl">Your bag is waiting.</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-neutral-500">Explore considered pieces, find your favourites and they will be waiting here for you.</p>
            <Link href="/categories" className="mt-8 inline-flex bg-[#090909] px-9 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-[#9A7B46]">Explore the collection</Link>
          </section>
        ) : (
          <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-14">
            <section>
              <div className="mb-2 flex items-center justify-between gap-3"><h2 className="font-serif text-2xl">Selected pieces <span className="font-sans text-sm text-neutral-400">({cart.items.length})</span></h2><button type="button" onClick={() => void clearBag()} disabled={clearing || Boolean(busyVariant)} className="text-[10px] uppercase tracking-wider text-neutral-500 underline underline-offset-4 transition hover:text-alert disabled:opacity-40">{clearing ? "Clearing…" : "Clear bag"}</button></div>
              <div className="divide-y divide-neutral-200 border-y border-neutral-200">
                {(() => {
                  const parcels = parcelsOf(cart.items);
                  const renderItem = (item: CartItem) => {
                  const busy = busyVariant === item.variantId || clearing;
                  const available = item.available !== false;
                  return (
                    <article key={item.id} className="grid grid-cols-[104px_minmax(0,1fr)] gap-4 py-6 sm:grid-cols-[148px_minmax(0,1fr)_auto] sm:gap-6 sm:py-7">
                      <Link href={`/products/${item.slug}`} className="group relative block overflow-hidden bg-[#ECE5D8]">
                        {item.image ? <img src={sizedImage(item.image) ?? item.image} alt={item.title} loading="lazy" className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-[1.04]" /> : <div className="flex aspect-[4/5] items-center justify-center text-[10px] tracking-[0.2em] text-neutral-400">JEEVA</div>}
                        {!available && <span className="absolute inset-x-0 bottom-0 bg-black/75 px-2 py-2 text-center text-[8px] uppercase tracking-wider text-white">Unavailable</span>}
                      </Link>
                      <div className="flex min-w-0 flex-col">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0"><Link href={`/products/${item.slug}`} className="font-serif text-lg leading-snug transition hover:text-[#9A7B46] sm:text-xl">{item.title}</Link><div className="mt-2 space-y-1 text-[11px] text-neutral-500">{item.size && <p>Size: {item.size}</p>}{item.colorName && <p className="flex items-center gap-2">Colour: {item.colorHex && <span className="h-3 w-3 rounded-full border border-neutral-300" style={{ backgroundColor: item.colorHex }} />}{item.colorName}</p>}</div></div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-semibold tabular-nums">{formatINR(item.price)}</p>
                            {item.originalPrice && Number(item.originalPrice) > Number(item.price) && <p className="text-[11px] tabular-nums text-neutral-400 line-through">{formatINR(item.originalPrice)}</p>}
                            {(item.offerTitle || item.dealName) && <p className="mt-1 max-w-[12rem] text-[10px] font-semibold uppercase tracking-wider text-[#9A7B46]">{item.offerTitle ? `Offer: ${item.offerTitle}` : item.dealName}</p>}
                          </div>
                        </div>
                        {!available && <p className="mt-3 border-l-2 border-warn/40 pl-3 text-[11px] leading-5 text-warn">{item.availabilityMessage || "This item needs attention before checkout."}</p>}
                        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-3 pt-5">
                          <div className="inline-flex h-9 items-center border border-neutral-300 bg-white">
                            <button type="button" aria-label={`Decrease quantity of ${item.title}`} disabled={busy || item.quantity <= 1 || !available} onClick={() => void updateQuantity(item, item.quantity - 1)} className="h-9 w-9 text-lg disabled:cursor-not-allowed disabled:opacity-30">−</button>
                            <span aria-live="polite" className="min-w-8 text-center text-xs tabular-nums">{busyVariant === item.variantId ? "…" : item.quantity}</span>
                            <button type="button" aria-label={`Increase quantity of ${item.title}`} disabled={busy || !available || item.quantity >= Math.min(item.stock, 10)} onClick={() => void updateQuantity(item, item.quantity + 1)} className="h-9 w-9 text-lg disabled:cursor-not-allowed disabled:opacity-30">+</button>
                          </div>
                          <span className="text-[10px] text-neutral-400">{item.stock > 0 ? `${item.stock} available` : "Out of stock"}</span>
                          {available && <button type="button" disabled={busy} onClick={() => void updateSaved(item, true)} className="text-[10px] text-neutral-500 underline underline-offset-4 hover:text-[#9A7B46] disabled:opacity-40">Save for later</button>}
                          <button type="button" disabled={busy} onClick={() => void removeItem(item)} className="text-[10px] text-neutral-500 underline underline-offset-4 transition hover:text-alert disabled:opacity-40">Remove</button>
                        </div>
                      </div>
                      <p className="col-span-2 text-right text-sm font-semibold tabular-nums sm:col-span-1 sm:pt-1">{formatINR(item.lineTotal)}</p>
                    </article>
                  );
                  };
                  if (parcels.length < 2) return cart.items.map(renderItem);
                  return parcels.map((parcel, index) => (
                    <div key={parcel.key} className="py-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-5">
                        <p className="flex items-center gap-2 text-[11px] text-neutral-500">
                          <span className="rounded-full bg-[#090909] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">Parcel {index + 1} of {parcels.length}</span>
                          <span>Sold and shipped by {parcel.href ? <Link href={parcel.href} className="font-semibold text-neutral-900 underline-offset-4 hover:underline">{parcel.name}</Link> : <span className="font-semibold text-neutral-900">{parcel.name}</span>}</span>
                        </p>
                        <span className="text-[10px] text-neutral-400">Ships on its own</span>
                      </div>
                      <div className="divide-y divide-neutral-200">{parcel.items.map(renderItem)}</div>
                    </div>
                  ));
                })()}
              </div>
              {(cart.unavailableCount ?? 0) > 0 && <div className="mt-5 border border-warn/40 bg-warn-soft p-4 text-xs leading-5 text-warn"><strong>{cart.unavailableCount} item(s) need attention.</strong> Remove unavailable items or correct quantities before proceeding to checkout. Items are never silently removed from your bag.</div>}
            </section>

            <aside className="lg:sticky lg:top-24">
              <div className="border border-neutral-200 bg-white p-5 sm:p-7">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#9A7B46]">A clear view of your order</p>
                <h2 className="mt-2 font-serif text-2xl">Order summary</h2>
                <div className="mt-7 space-y-4 text-sm">
                  <div className="flex justify-between gap-4"><span className="text-neutral-500">Items ({cart.itemCount})</span><span className="font-medium tabular-nums">{formatINR(cart.subtotal)}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-neutral-500">Shipping</span>{cart.freeShipping ? <span className="text-right text-xs font-semibold text-ok">Free delivery (seller offer)</span> : <span className="text-right text-xs text-neutral-500">Calculated after PIN code check</span>}</div>
                  <div className="flex justify-between gap-4"><span className="text-neutral-500">Discounts</span><span className="text-xs text-neutral-400">Applied offers at checkout</span></div>
                </div>
                <div className="my-6 border-t border-neutral-200" />
                <div className="flex items-end justify-between gap-4"><span className="text-sm font-semibold">Items subtotal</span><span className="font-serif text-2xl tabular-nums">{formatINR(cart.subtotal)}</span></div>
                <p className="mt-2 text-[10px] leading-5 text-neutral-400">Final payable amount, delivery charges and any eligible offers are confirmed at checkout.</p>
                {parcelsOf(cart.items).length > 1 && (
                  <div className="mt-5 flex gap-3 rounded-[12px] bg-[#F3EFE7] p-4 text-[11px] leading-5 text-neutral-600">
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-neutral-900" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9" /></svg>
                    <p><strong className="text-neutral-900">Arrives in {parcelsOf(cart.items).length} parcels.</strong> Each seller packs and ships their own items, so parcels may arrive on different days. You pay the delivery charge once for the whole order.</p>
                  </div>
                )}
                {cart.checkoutReady ? <Link href="/checkout" className="mt-7 flex w-full items-center justify-center gap-3 bg-[#090909] px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-[#9A7B46]">Proceed to checkout <span aria-hidden="true">↗</span></Link> : <button type="button" disabled className="mt-7 w-full cursor-not-allowed bg-neutral-300 px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-500">Resolve bag items to continue</button>}
                <div className="mt-5 flex items-center justify-center gap-2 text-[10px] text-neutral-500"><span className="text-[#9A7B46]">✦</span> Secure checkout · Trusted payment options</div>
                <Link href="/categories" className="mt-6 block text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-600 underline underline-offset-4 hover:text-[#9A7B46]">Continue shopping</Link>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-center text-[9px] uppercase tracking-wider text-neutral-500"><div className="border border-neutral-200 bg-white px-2 py-4"><span className="mb-2 block text-base text-[#9A7B46]">◇</span>Carefully selected</div><div className="border border-neutral-200 bg-white px-2 py-4"><span className="mb-2 block text-base text-[#9A7B46]">⌁</span>Secure checkout</div></div>
            </aside>
          </div>
        )}

        {(cart.savedItems?.length ?? 0) > 0 && <section className="mt-16 border-t border-neutral-200 pt-9"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[0.24em] text-[#9A7B46]">Keep them close</p><h2 className="mt-2 font-serif text-3xl">Saved for later <span className="font-sans text-sm text-neutral-400">({cart.savedItems?.length})</span></h2></div><p className="text-xs text-neutral-500">Your considered choices, ready when you are.</p></div><div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cart.savedItems?.map((item) => <article key={item.id} className="flex gap-4 border border-neutral-200 bg-white p-4"><Link href={`/products/${item.slug}`} className="w-24 shrink-0 bg-[#ECE5D8]">{item.image ? <img src={sizedImage(item.image) ?? item.image} alt={item.title} loading="lazy" className="aspect-[4/5] w-full object-cover" /> : <div className="aspect-[4/5]" />}</Link><div className="min-w-0"><Link href={`/products/${item.slug}`} className="font-serif text-base hover:text-[#9A7B46]">{item.title}</Link><p className="mt-2 text-sm font-semibold">{formatINR(item.price)}</p><p className="mt-1 text-[10px] text-neutral-500">{item.stock > 0 ? `${item.stock} available` : "Out of stock"}</p><div className="mt-4 flex flex-wrap gap-4"><button type="button" disabled={Boolean(busyVariant) || clearing || item.available === false || item.stock < 1} onClick={() => void updateSaved(item, false)} className="text-[10px] font-semibold uppercase tracking-wider text-[#9A7B46] underline underline-offset-4 disabled:opacity-40">Move to bag</button><button type="button" disabled={Boolean(busyVariant) || clearing} onClick={() => void removeItem(item)} className="text-[10px] uppercase tracking-wider text-neutral-500 underline underline-offset-4 disabled:opacity-40">Remove</button></div></div></article>)}</div></section>}
        <footer className="mt-16 border-t border-neutral-200 pt-5 text-center text-[9px] uppercase tracking-[0.2em] text-neutral-400">JEEVA · Make every choice feel like your own</footer>
      </div>
    </main>
  );
}
