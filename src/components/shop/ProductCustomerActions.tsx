"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function ProductCustomerActions({ productId, title, slug }: { productId: string; title: string; slug: string }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    // Ask only about this product (the whole wishlist is not loaded on a product page).
    fetch(`/api/customer/wishlist?productId=${encodeURIComponent(productId)}`, { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const data = await response.json();
      if (active) setSaved(data.saved === true);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [productId]);

  // Optimistic: the heart changes at once; it flips back if the server says no.
  async function toggleWishlist() {
    const wasSaved = saved;
    setBusy(true); setMessage("");
    setSaved(!wasSaved);
    try {
      const response = await fetch("/api/customer/wishlist", {
        method: wasSaved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) { setSaved(wasSaved); router.push("/account/login?next=" + encodeURIComponent("/products/" + slug)); return; }
      if (!response.ok) throw new Error(data.error || "Unable to update wishlist.");
      setMessage(wasSaved ? "Removed from your wishlist." : "Saved to your wishlist.");
    } catch (error) { setSaved(wasSaved); setMessage(error instanceof Error ? error.message : "Unable to update wishlist."); }
    finally { setBusy(false); }
  }

  async function shareProduct() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setMessage("Product link copied."); }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") setMessage("Unable to share this product.");
    }
  }

  return <div className="mt-4 flex flex-wrap items-center gap-3">
    <button type="button" onClick={toggleWishlist} disabled={busy} aria-pressed={saved} className="border border-onyx/20 px-5 py-3 text-[10px] uppercase tracking-[.18em] transition hover:border-gold-deep disabled:opacity-50">
      {saved ? "♥ Saved to wishlist" : "♡ Add to wishlist"}
    </button>
    <button type="button" onClick={shareProduct} className="border border-onyx/20 px-5 py-3 text-[10px] uppercase tracking-[.18em] transition hover:border-gold-deep">Share product ↗</button>
    {message && <p role="status" aria-live="polite" className="w-full text-xs text-gold-deep">{message}</p>}
  </div>;
}
