"use client";

import Link from "next/link";

export default function ProductManagerHeaderActions() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href="/admin/categories"
        className="border border-[#B99A68]/40 px-4 py-3 text-xs uppercase tracking-wider text-[#D9BD8D] transition hover:border-[#D9BD8D]"
      >
        Manage categories
      </Link>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("jeeva:open-product-form"))}
        className="bg-[#B99A68] px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#090909] transition hover:bg-[#D9BD8D]"
      >
        + Add product
      </button>
    </div>
  );
}
