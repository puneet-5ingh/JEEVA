"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Storefront error:", error.digest ?? error.message);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-6 py-24 text-center">
      <p className="text-xs uppercase tracking-[0.3em] text-mist">Something went wrong</p>
      <h1 className="mt-4 text-3xl font-medium text-onyx">We could not load this page</h1>
      <p className="mt-4 text-sm leading-7 text-mist">Your bag and your orders are safe. Please try again in a moment.</p>
      {error.digest && <p className="mt-3 text-[11px] text-mist">Reference: {error.digest}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-3 text-xs uppercase tracking-[0.18em]">
        <button type="button" onClick={reset} className="bg-onyx px-6 py-3 text-white">Try again</button>
        <Link href="/" className="border border-onyx/20 px-6 py-3 text-onyx">Home</Link>
      </div>
    </main>
  );
}
