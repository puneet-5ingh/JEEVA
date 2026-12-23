"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Storefront error:", error.digest ?? error.message);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center px-6 py-24 text-center">
      <div className="max-w-xl">
        <p className="text-[10px] uppercase tracking-[0.34em] text-[#9a7b46]">A moment, please</p>
        <h1 className="mt-5 font-display [text-wrap:balance] text-4xl leading-tight text-onyx sm:text-5xl">We could not load this page.</h1>
        <span aria-hidden="true" className="mx-auto mt-6 block h-px w-16 bg-[#b99a68]/60" />
        <p className="mt-6 text-sm leading-7 text-neutral-600 [text-wrap:pretty]">Your bag and your orders are safe. Please try again in a moment.</p>
        {error.digest && <p className="mt-3 text-[11px] text-neutral-500">Reference: {error.digest}</p>}
        <div className="mt-9 flex flex-wrap justify-center gap-3 text-[11px] uppercase tracking-[0.2em]">
          <button type="button" onClick={reset} className="jeeva-gold-sweep relative overflow-hidden bg-onyx px-7 py-3.5 text-[#f5f0e7]"><span className="relative z-10">Try again</span></button>
          <Link href="/" className="border border-onyx/20 px-7 py-3.5 text-onyx transition hover:border-[#b99a68] hover:text-[#8a6b34]">Home</Link>
        </div>
      </div>
    </main>
  );
}
