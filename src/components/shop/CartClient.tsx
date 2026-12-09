"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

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
};

type CartData = {
  items: CartItem[];
  savedItems?: CartItem[];
  subtotal: number | string;
  itemCount: number;
};

function formatINR(value: number | string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));
}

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
    subtotal: 0,
    itemCount: 0,
  });
  const [savedItems, setSavedItems] = useState<CartItem[]>([]);\n  const [loading, setLoading] = useState(true);
  const [busyVariant, setBusyVariant] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadCart = useCallback(async () => {
    setError("");

    try {
      const response = await fetch("/api/cart/items", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const data = (await response.json()) as CartData;

      setCart({
        items: Array.isArray(data.items) ? data.items : [],
        subtotal: data.subtotal ?? 0,
        itemCount: data.itemCount ?? 0,
      });
      setSavedItems(Array.isArray(data.savedItems) ? data.savedItems : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load your cart."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCart();
  }, [loadCart]);

  async function updateQuantity(item: CartItem, nextQuantity: number) {
    if (busyVariant) return;

    if (nextQuantity < 1) return;

    if (nextQuantity > Math.min(item.stock, 10)) {
      setError(`Only ${item.stock} units are currently available.`);
      return;
    }

    if (nextQuantity === item.quantity) return;

    setBusyVariant(item.variantId);
    setError("");

    try {
      const response = await fetch("/api/cart/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId: item.variantId,
          quantity: nextQuantity,
        }),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      await loadCart();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update quantity."
      );
    } finally {
      setBusyVariant(null);
    }
  }

  async function removeItem(item: CartItem) {
    if (busyVariant) return;

    setBusyVariant(item.variantId);
    setError("");

    try {
      const response = await fetch("/api/cart/items", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: item.variantId }),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      await loadCart();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not remove this item."
      );
    } finally {
      setBusyVariant(null);
    }
  }

  async function updateSaved(item: CartItem, savedForLater: boolean) {
    if (busyVariant) return;
    setBusyVariant(item.variantId);
    setError("");
    try {
      const response = await fetch("/api/cart/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: item.variantId, savedForLater }),
      });
      if (!response.ok) throw new Error(await readError(response));
      await loadCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update saved items.");
    } finally { setBusyVariant(null); }
  }

  if (loading) {
    return (
      <main className="min-h-[60vh] bg-[#faf9f6] px-4 py-20">
        <div className="mx-auto max-w-6xl text-center">
          <p className="text-xs uppercase tracking-[0.25em] text-neutral-500">
            JEEVA
          </p>
          <p className="mt-5 text-sm text-neutral-600">
            Loading your shopping bag...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#faf9f6] px-4 py-10 text-neutral-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 border-b border-neutral-200 pb-7">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#9a7b46]">
            JEEVA COLLECTION
          </p>
          <h1 className="mt-3 font-serif text-4xl sm:text-5xl">
            Your Shopping Bag
          </h1>
          <p className="mt-3 text-sm text-neutral-500">
            {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"} in your bag
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {cart.items.length === 0 ? (
          <section className="py-16 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#eeeae2] text-3xl">
              ♡
            </div>
            <h2 className="mt-7 font-serif text-3xl">
              Your bag is waiting
            </h2>
            <p className="mt-3 text-sm text-neutral-500">
              Discover something special and add it to your bag.
            </p>
            <Link
              href="/"
              className="mt-8 inline-flex bg-black px-9 py-4 text-xs font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-[#9a7b46]"
            >
              Continue Shopping
            </Link>
          </section>
        ) : (
          <div className="grid gap-10 lg:grid-cols-[1fr_350px]">
            <section className="space-y-0">
              {cart.items.map((item) => {
                const isBusy = busyVariant === item.variantId;

                return (
                  <article
                    key={item.id}
                    className="grid grid-cols-[104px_1fr] gap-4 border-b border-neutral-200 py-6 sm:grid-cols-[140px_1fr_auto]"
                  >
                    <Link
                      href={`/products/${item.slug}`}
                      className="block overflow-hidden bg-[#eeeae2]"
                    >
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.title}
                          className="aspect-[4/5] h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex aspect-[4/5] items-center justify-center text-xs text-neutral-400">
                          JEEVA
                        </div>
                      )}
                    </Link>

                    <div className="flex min-w-0 flex-col">
                      <Link
                        href={`/products/${item.slug}`}
                        className="font-serif text-lg leading-snug transition hover:text-[#9a7b46] sm:text-xl"
                      >
                        {item.title}
                      </Link>

                      <div className="mt-2 space-y-1 text-xs text-neutral-500">
                        {item.size && <p>Size: {item.size}</p>}
                        {item.colorName && (
                          <p className="flex items-center gap-2">
                            Colour:
                            {item.colorHex && (
                              <span
                                className="inline-block h-3 w-3 rounded-full border border-neutral-300"
                                style={{ backgroundColor: item.colorHex }}
                              />
                            )}
                            {item.colorName}
                          </p>
                        )}
                      </div>

                      <p className="mt-3 text-sm font-semibold">
                        {formatINR(item.price)}
                      </p>

                      <div className="mt-auto flex flex-wrap items-center gap-4 pt-5">
                        <div className="inline-flex items-center border border-neutral-300 bg-white">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            disabled={isBusy || item.quantity <= 1}
                            onClick={() =>
                              void updateQuantity(item, item.quantity - 1)
                            }
                            className="h-9 w-9 text-lg disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            −
                          </button>

                          <span className="min-w-9 text-center text-sm tabular-nums">
                            {isBusy ? "…" : item.quantity}
                          </span>

                          <button
                            type="button"
                            aria-label="Increase quantity"
                            disabled={isBusy || item.quantity >= Math.min(item.stock, 10)}
                            onClick={() =>
                              void updateQuantity(item, item.quantity + 1)
                            }
                            className="h-9 w-9 text-lg disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            +
                          </button>
                        </div>

                        <button type="button" disabled={isBusy} onClick={() => void updateSaved(item, true)} className="text-xs text-neutral-500 underline underline-offset-4 disabled:opacity-40">Save for later</button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void removeItem(item)}
                          className="text-xs text-neutral-500 underline underline-offset-4 transition hover:text-red-600 disabled:opacity-40"
                        >
                          Remove
                        </button>

                        <span className="text-xs text-neutral-400">
                          {item.stock > 0
                            ? `${item.stock} available`
                            : "Out of stock"}
                        </span>
                      </div>
                    </div>

                    <div className="col-span-2 text-right sm:col-span-1">
                      <p className="text-sm font-semibold tabular-nums">
                        {formatINR(item.lineTotal)}
                      </p>
                    </div>
                  </article>
                );
              })}
            </section>

            <aside className="h-fit border border-neutral-200 bg-white p-6 sm:p-7">
              <h2 className="font-serif text-2xl">Order Summary</h2>

              <div className="mt-7 flex items-center justify-between text-sm">
                <span className="text-neutral-500">
                  Subtotal ({cart.itemCount} items)
                </span>
                <span className="font-medium tabular-nums">
                  {formatINR(cart.subtotal)}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="text-neutral-500">Shipping</span>
                <span className="text-neutral-500">
                  Calculated at checkout
                </span>
              </div>

              <div className="my-6 h-px bg-neutral-200" />

              <div className="flex items-center justify-between">
                <span className="font-semibold">Estimated Total</span>
                <span className="text-xl font-semibold tabular-nums">
                  {formatINR(cart.subtotal)}
                </span>
              </div>

              <Link
                href="/checkout"
                className="mt-7 block w-full bg-black px-5 py-4 text-center text-xs font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-neutral-800"
              >
                Proceed to Checkout
              </Link>

              <Link
                href="/"
                className="mt-6 block text-center text-xs font-semibold uppercase tracking-[0.16em] text-neutral-600 underline underline-offset-4 hover:text-black"
              >
                Continue Shopping
              </Link>
            </aside>
          </div>
        )}

        {savedItems.length > 0 && <section className="mt-16 border-t border-neutral-200 pt-8"><h2 className="font-serif text-2xl">Saved for later ({savedItems.length})</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">{savedItems.map(item=><article key={item.id} className="flex gap-4 border border-neutral-200 bg-white p-4"><Link href={`/products/${item.slug}`} className="w-24 shrink-0 bg-[#eeeae2]">{item.image?<img src={item.image} alt={item.title} className="aspect-[4/5] w-full object-cover"/>:<div className="aspect-[4/5]"/>}</Link><div className="min-w-0"><Link href={`/products/${item.slug}`} className="font-serif">{item.title}</Link><p className="mt-2 text-sm">{formatINR(item.price)}</p><p className="mt-1 text-xs text-neutral-500">{item.stock>0?`${item.stock} available`:"Out of stock"}</p><div className="mt-3 flex gap-4"><button type="button" disabled={Boolean(busyVariant)||item.stock<1} onClick={()=>void updateSaved(item,false)} className="text-xs underline disabled:opacity-40">Move to bag</button><button type="button" disabled={Boolean(busyVariant)} onClick={()=>void removeItem(item)} className="text-xs text-red-700 underline disabled:opacity-40">Remove</button></div></div></article>)}</div></section>}
      </div>
    </main>
  );
}


