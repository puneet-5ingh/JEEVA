import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <main className="relative isolate flex min-h-[72vh] items-center justify-center overflow-hidden px-6 py-24 text-center">
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center font-display text-[38vw] leading-none text-[#b99a68]/[0.07] sm:text-[22rem]">404</span>
      <div className="max-w-xl">
        <p className="text-[10px] uppercase tracking-[0.34em] text-[#9a7b46]">Error 404 · JEEVA</p>
        <h1 className="mt-5 font-display [text-wrap:balance] text-5xl leading-[1.05] text-onyx sm:text-6xl">This piece has moved on.</h1>
        <span aria-hidden="true" className="mx-auto mt-6 block h-px w-16 bg-[#b99a68]/60" />
        <p className="mt-6 text-sm leading-7 text-neutral-600 [text-wrap:pretty]">The link may be old, or the piece may have found its home. The current collection is waiting for you.</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3 text-[11px] uppercase tracking-[0.2em]">
          <Link href="/" className="jeeva-gold-sweep relative overflow-hidden bg-onyx px-7 py-3.5 text-[#f5f0e7]"><span className="relative z-10">Back to home</span></Link>
          <Link href="/categories" className="border border-onyx/20 px-7 py-3.5 text-onyx transition hover:border-[#b99a68] hover:text-[#8a6b34]">Categories</Link>
          <Link href="/sale" className="border border-onyx/20 px-7 py-3.5 text-onyx transition hover:border-[#b99a68] hover:text-[#8a6b34]">Sale</Link>
        </div>
      </div>
    </main>
  );
}
