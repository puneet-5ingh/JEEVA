"use client";

import Link from "next/link";

export default function ProductManagerHeaderActions() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href="/admin/categories"
        className="border border-[#0A0A0A]/40 px-4 py-3 text-xs uppercase tracking-wider text-[#0A0A0A] transition hover:border-[#0A0A0A]"
      >
        Manage categories
      </Link>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("jeeva:open-product-form"))}
        className="bg-[#0A0A0A] px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#FFFFFF] transition hover:bg-[#0A0A0A]"
      >
        + Add product
      </button>
    </div>
  );
}
