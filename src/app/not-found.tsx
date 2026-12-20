import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-6 py-24 text-center">
      <p className="text-xs uppercase tracking-[0.3em] text-mist">Error 404</p>
      <h1 className="mt-4 text-4xl font-medium text-onyx">This page is not available</h1>
      <p className="mt-4 text-sm leading-7 text-mist">The link may be old, or the piece may have moved. Explore the current collection instead.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3 text-xs uppercase tracking-[0.18em]">
        <Link href="/" className="bg-onyx px-6 py-3 text-white">Home</Link>
        <Link href="/categories" className="border border-onyx/20 px-6 py-3 text-onyx">Categories</Link>
        <Link href="/sale" className="border border-onyx/20 px-6 py-3 text-onyx">Sale</Link>
      </div>
    </main>
  );
}
