"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ExportButtons from "@/components/admin/ExportButtons";
import { useAdminLive } from "@/lib/admin-live";

type Counts = { total: number; ACTIVE: number; PENDING_APPROVAL: number; DRAFT: number; ARCHIVED: number };
type Sales = { revenue: string; units: number; lines: number };

type SellerRow = {
  id: string; name: string; businessName: string | null; email: string | null; phone: string | null; gstin: string | null;
  status: string; commissionType: string; commissionValue: string | null; settlementMode: string | null;
  createdAt: string; approvedAt: string | null; loginEmail: string | null; loginName: string | null;
  pickupCount: number; lastProductAt: string | null; counts: Counts; sales30: Sales;
};

type SellerDetail = SellerRow & { notes: string | null; bankAccountHolder: string | null; bankAccountLast4: string | null; bankIfsc: string | null };

type ProductRow = {
  id: string; title: string; status: string; price: string; sellerCostPrice: string | null; reviewNote: string | null;
  createdAt: string; updatedAt: string; category: string | null; skus: string[]; skuCount: number; stock: number; mediaCount: number;
};

type ActivityRow = { action: string; entity: string; entityId: string; after: unknown; createdAt: string; actor: string };

type Detail = { seller: SellerDetail; products: ProductRow[]; sales30: Sales; activity: ActivityRow[] };

type SortKey = "name" | "products" | "live" | "waiting" | "revenue" | "last";
type QuickFilter = "ALL" | "ACTIVE" | "INACTIVE" | "WAITING" | "LIVE" | "NO_PRODUCTS";

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Live", PENDING_APPROVAL: "Waiting approval", DRAFT: "Needs changes", ARCHIVED: "Archived" };
const STATUS_TONE: Record<string, string> = { ACTIVE: "text-emerald-300", PENDING_APPROVAL: "text-amber-300", DRAFT: "text-rose-300", ARCHIVED: "text-[#A7A198]" };
const ACTION_LABEL: Record<string, string> = {
  SELLER_ACTIVATED: "Seller activated", SELLER_DEACTIVATED: "Seller deactivated", PRODUCT_APPROVED: "Product approved",
  PRODUCT_SENT_BACK: "Product sent back", PRODUCT_ARCHIVED: "Product archived", PRODUCT_RESTORED: "Product restored",
};

const inr = (value: string | number | null) => (value === null || value === "" ? "—" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value)));
const date = (value: string | null) => (value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const dateTime = (value: string) => new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

const panel = "border border-[#B99A68]/20 bg-[#111110] p-5";
const input = "w-full border border-white/15 bg-[#0B0B0A] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const button = "border border-[#B99A68]/50 px-3 py-1.5 text-xs text-[#E8D8BD] hover:bg-[#B99A68]/10 disabled:opacity-40";
const chip = (on: boolean) => `border px-3 py-1.5 text-[11px] uppercase tracking-wider ${on ? "border-[#B99A68] bg-[#B99A68]/15 text-[#F5F0E7]" : "border-white/15 text-[#A7A198] hover:border-[#B99A68]/60"}`;

const sellerName = (s: SellerRow) => s.businessName || s.name;

export default function SellerManageClient() {
  const [sellers, setSellers] = useState<SellerRow[]>([]);
  const [query, setQuery] = useState("");
  const [quick, setQuick] = useState<QuickFilter>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("revenue");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [productFilter, setProductFilter] = useState("ALL");
  const [productQuery, setProductQuery] = useState("");
  const [archiveLive, setArchiveLive] = useState(true);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const loadSellers = useCallback(async () => {
    const response = await fetch("/api/admin/seller-manage", { cache: "no-store" });
    if (response.ok) setSellers((await response.json()).sellers);
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailError(null);
    try {
      const response = await fetch(`/api/admin/seller-manage/${id}`, { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (response.ok) setDetail(result as Detail);
      else { setDetail(null); setDetailError(result.error || `Could not load this seller (status ${response.status}).`); }
    } catch {
      setDetail(null);
      setDetailError("Could not reach the server. Check your connection and try again.");
    }
  }, []);

  useAdminLive(loadSellers);
  useEffect(() => { void loadSellers(); }, [loadSellers]);
  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else { setDetail(null); setDetailError(null); }
  }, [selectedId, loadDetail]);

  const totals = useMemo(() => ({
    sellers: sellers.length,
    active: sellers.filter((s) => s.status === "ACTIVE").length,
    inactive: sellers.filter((s) => s.status !== "ACTIVE").length,
    products: sellers.reduce((sum, s) => sum + s.counts.total, 0),
    live: sellers.reduce((sum, s) => sum + s.counts.ACTIVE, 0),
    waiting: sellers.reduce((sum, s) => sum + s.counts.PENDING_APPROVAL, 0),
    revenue: sellers.reduce((sum, s) => sum + Number(s.sales30.revenue), 0),
    units: sellers.reduce((sum, s) => sum + s.sales30.units, 0),
  }), [sellers]);

  const visibleSellers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = sellers.filter((s) => {
      if (quick === "ACTIVE" && s.status !== "ACTIVE") return false;
      if (quick === "INACTIVE" && s.status === "ACTIVE") return false;
      if (quick === "WAITING" && s.counts.PENDING_APPROVAL === 0) return false;
      if (quick === "LIVE" && s.counts.ACTIVE === 0) return false;
      if (quick === "NO_PRODUCTS" && s.counts.total !== 0) return false;
      if (!q) return true;
      return [s.name, s.businessName, s.email, s.phone, s.gstin, s.loginEmail].some((v) => (v ?? "").toLowerCase().includes(q));
    });
    const value = (s: SellerRow): number | string => {
      switch (sortKey) {
        case "name": return sellerName(s).toLowerCase();
        case "products": return s.counts.total;
        case "live": return s.counts.ACTIVE;
        case "waiting": return s.counts.PENDING_APPROVAL;
        case "revenue": return Number(s.sales30.revenue);
        case "last": return s.lastProductAt ? new Date(s.lastProductAt).getTime() : 0;
      }
    };
    return [...filtered].sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      const order = av < bv ? -1 : av > bv ? 1 : 0;
      return sortDir === "asc" ? order : -order;
    });
  }, [sellers, query, quick, sortKey, sortDir]);

  const visibleProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return (detail?.products ?? []).filter((p) => {
      if (productFilter !== "ALL" && p.status !== productFilter) return false;
      if (!q) return true;
      return p.title.toLowerCase().includes(q) || p.skus.some((sku) => sku.toLowerCase().includes(q));
    });
  }, [detail, productFilter, productQuery]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir(key === "name" ? "asc" : "desc"); }
  }

  async function call(url: string, init: RequestInit, okText: string) {
    setBusy(true);
    setMessage(null);
    const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setMessage({ tone: "error", text: result.error || "Something went wrong. Please try again." });
      return false;
    }
    setMessage({ tone: "ok", text: okText });
    await loadSellers();
    if (selectedId) await loadDetail(selectedId);
    return true;
  }

  function setSellerStatus(seller: SellerDetail, next: "ACTIVE" | "INACTIVE") {
    if (next === "INACTIVE" && !window.confirm(`Deactivate ${sellerName(seller)}? Their seller portal will be blocked.${archiveLive ? " Their live products will be archived and hidden from the storefront." : ""}`)) return;
    const text = next === "INACTIVE"
      ? `${sellerName(seller)} deactivated.${archiveLive ? " Their live products were archived." : ""}`
      : `${sellerName(seller)} activated.`;
    void call(`/api/admin/seller-manage/${seller.id}`, { method: "PATCH", body: JSON.stringify({ status: next, archiveLiveProducts: archiveLive }) }, text);
  }

  function productAction(product: ProductRow, action: "approve" | "reject" | "archive" | "restore") {
    const note = (rejectNotes[product.id] ?? "").trim();
    if (action === "reject" && !note) {
      setMessage({ tone: "error", text: "Write a short reason before sending it back." });
      return;
    }
    if (action === "archive" && !window.confirm(`Archive "${product.title}"? It will be hidden from the storefront.`)) return;
    const done = { approve: "approved", reject: "sent back to the seller", archive: "archived", restore: "restored" }[action];
    void call(`/api/admin/seller-manage/products/${product.id}`, { method: "PATCH", body: JSON.stringify({ action, note: note || undefined }) }, `${product.title} ${done}.`);
  }

  function exportSellers() {
    return [
      ["Seller", "Business", "Email", "Phone", "GSTIN", "Status", "Products", "Live", "Waiting approval", "Revenue 30d", "Items 30d", "Last product", "Joined"],
      ...visibleSellers.map((s) => [s.name, s.businessName ?? "", s.email ?? "", s.phone ?? "", s.gstin ?? "", s.status, s.counts.total, s.counts.ACTIVE, s.counts.PENDING_APPROVAL, s.sales30.revenue, s.sales30.units, s.lastProductAt ? date(s.lastProductAt) : "", date(s.createdAt)]),
    ];
  }

  const seller = detail?.seller ?? null;
  const sortMark = (key: SortKey) => (sortKey === key ? (sortDir === "asc" ? " ▲" : " ▼") : "");

  return (
    <div className="space-y-8">
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${totals.waiting ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>{totals.waiting ? `${totals.waiting} products from sellers are waiting for approval` : "No seller product is waiting for approval"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · sellers</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Sellers brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">{totals.sellers} sellers · {totals.active} active · {totals.inactive} inactive · {totals.products} products · {totals.live} live · revenue 30d {inr(totals.revenue)}.</p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Sellers", totals.sellers],
          ["Active", totals.active],
          ["Inactive", totals.inactive],
          ["Products", totals.products],
          ["Live products", totals.live],
          ["Waiting approval", totals.waiting],
          ["Revenue 30d", inr(totals.revenue)],
          ["Items sold 30d", totals.units],
        ].map(([label, value]) => (
          <div key={String(label)} className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">{label}</p>
            <p className="mt-2 font-display text-2xl text-[#F5F0E7]">{value}</p>
          </div>
        ))}
      </section>

      {message && (
        <p className={`border px-4 py-3 text-sm ${message.tone === "ok" ? "border-emerald-400/30 text-emerald-200" : "border-rose-400/30 text-rose-200"}`}>{message.text}</p>
      )}

      <section className={panel}>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="min-w-[240px] flex-1 text-[10px] uppercase tracking-wider text-[#8F887E]">
            Search
            <input className={`${input} mt-1`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, business, email, phone, GSTIN" />
          </label>
          <ExportButtons filename={`sellers-${new Date().toISOString().slice(0, 10)}.csv`} rows={exportSellers()} />
          {/* A CSV download from an API route: a plain link is correct here, not client-side navigation. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/api/admin/sellers/export" download className="border border-[#B99A68]/40 px-3 py-2 text-[10px] uppercase tracking-[0.18em] text-[#E7C990] transition hover:border-[#E7C990]">Full seller sheet (CSV)</a>
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {([["ALL", "All"], ["ACTIVE", "Active"], ["INACTIVE", "Inactive"], ["WAITING", "Has waiting products"], ["LIVE", "Has live products"], ["NO_PRODUCTS", "No products yet"]] as [QuickFilter, string][]).map(([key, label]) => (
            <button key={key} type="button" className={chip(quick === key)} onClick={() => setQuick(key)}>{label}</button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-xs">
            <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]">
              <tr>
                <th className="pb-2 pr-4">Sr. No.</th>
                <th className="cursor-pointer pb-2" onClick={() => toggleSort("name")}>Seller{sortMark("name")}</th>
                <th className="pb-2 pr-6">Contact</th>
                <th className="pb-2 pr-6">Status</th>
                <th className="cursor-pointer pb-2 text-right" onClick={() => toggleSort("products")}>Products{sortMark("products")}</th>
                <th className="cursor-pointer pb-2 text-right" onClick={() => toggleSort("live")}>Live{sortMark("live")}</th>
                <th className="cursor-pointer pb-2 text-right" onClick={() => toggleSort("waiting")}>Waiting{sortMark("waiting")}</th>
                <th className="cursor-pointer pb-2 text-right" onClick={() => toggleSort("revenue")}>Revenue 30d{sortMark("revenue")}</th>
                <th className="pb-2 pr-6 text-right">Items 30d</th>
                <th className="cursor-pointer pb-2" onClick={() => toggleSort("last")}>Last product{sortMark("last")}</th>
                <th className="pb-2 pr-6" />
              </tr>
            </thead>
            <tbody>
              {visibleSellers.map((s, index) => (
                <tr key={s.id} className={`border-t border-white/10 ${selectedId === s.id ? "bg-[#B99A68]/10" : ""}`}>
                  <td className="py-2 pr-4 tabular-nums text-[#A7A198]">{index + 1}</td>
                  <td className="py-2 pr-6 text-[#E7DCCB]">{sellerName(s)}<span className="block text-[10px] text-[#777168]">{s.businessName ? s.name : ""}</span></td>
                  <td className="py-2 pr-6 text-[#A7A198]">{s.email || "—"}<span className="block text-[10px]">{s.phone || ""}</span></td>
                  <td className={`py-2 ${s.status === "ACTIVE" ? "text-emerald-300" : "text-rose-300"}`}>{s.status === "ACTIVE" ? "Active" : "Inactive"}</td>
                  <td className="py-2 pr-6 text-right tabular-nums">{s.counts.total}</td>
                  <td className="py-2 pr-6 text-right tabular-nums">{s.counts.ACTIVE}</td>
                  <td className="py-2 pr-6 text-right tabular-nums">{s.counts.PENDING_APPROVAL}</td>
                  <td className="py-2 pr-6 text-right tabular-nums text-[#D9BD8D]">{inr(s.sales30.revenue)}</td>
                  <td className="py-2 pr-6 text-right tabular-nums">{s.sales30.units}</td>
                  <td className="py-2 pr-6 text-[#A7A198]">{date(s.lastProductAt)}</td>
                  <td className="py-2 pr-6 text-right"><button type="button" className={button} onClick={() => setSelectedId(selectedId === s.id ? null : s.id)}>{selectedId === s.id ? "Close" : "Manage"}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visibleSellers.length && <p className="py-6 text-center text-sm text-[#777168]">No sellers match these filters.</p>}
        </div>
      </section>

      {selectedId && !detail && (
        <section className={panel}>
          <p className={`text-sm ${detailError ? "text-rose-200" : "text-[#A7A198]"}`}>{detailError ?? "Loading seller details…"}</p>
        </section>
      )}

      {seller && detail && (
        <>
          <section className={panel}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Seller profile</p>
                <h2 className="mt-2 font-display text-2xl text-[#F5F0E7]">{sellerName(seller)}</h2>
                <p className={`mt-1 text-xs ${seller.status === "ACTIVE" ? "text-emerald-300" : "text-rose-300"}`}>{seller.status === "ACTIVE" ? "Active — can use the seller portal" : "Inactive — seller portal blocked"}</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                {seller.status === "ACTIVE" ? (
                  <>
                    <label className="flex items-center gap-2 text-xs text-[#A7A198]">
                      <input type="checkbox" checked={archiveLive} onChange={(e) => setArchiveLive(e.target.checked)} />
                      Also archive this seller&apos;s live products
                    </label>
                    <button type="button" disabled={busy} className={button} onClick={() => setSellerStatus(seller, "INACTIVE")}>Deactivate seller</button>
                  </>
                ) : (
                  <button type="button" disabled={busy} className={button} onClick={() => setSellerStatus(seller, "ACTIVE")}>Activate seller</button>
                )}
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["Revenue (30 days)", inr(detail.sales30.revenue)],
                ["Items sold (30 days)", String(detail.sales30.units)],
                ["Order lines (30 days)", String(detail.sales30.lines)],
                ["Live / waiting / total", `${seller.counts.ACTIVE} / ${seller.counts.PENDING_APPROVAL} / ${seller.counts.total}`],
              ].map(([label, value]) => (
                <div key={label} className="border border-[#B99A68]/20 bg-[#111110] p-4">
                  <p className="text-[10px] uppercase tracking-wider text-[#8F887E]">{label}</p>
                  <p className="mt-2 font-display text-xl text-[#F5F0E7]">{value}</p>
                </div>
              ))}
            </div>

            <dl className="mt-5 grid gap-4 text-xs sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["Contact name", seller.name],
                ["Business", seller.businessName],
                ["Email", seller.email],
                ["Phone", seller.phone],
                ["GSTIN", seller.gstin],
                ["Linked login", seller.loginEmail ? `${seller.loginName || ""} ${seller.loginEmail}`.trim() : "Not linked"],
                ["Commission", seller.commissionType === "FIXED" ? `${inr(seller.commissionValue)} per unit` : `${seller.commissionValue ?? 0}%`],
                ["Settlement", seller.settlementMode?.replace(/_/g, " ").toLowerCase() ?? "—"],
                ["Pickup addresses", String(seller.pickupCount)],
                ["Joined", date(seller.createdAt)],
                ["Approved on", date(seller.approvedAt)],
                ["Bank", seller.bankAccountHolder ? `${seller.bankAccountHolder} · ••${seller.bankAccountLast4 ?? ""} · ${seller.bankIfsc ?? ""}` : "Not added"],
                ["Notes", seller.notes],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <dt className="text-[10px] uppercase tracking-wider text-[#8F887E]">{label}</dt>
                  <dd className="mt-1 text-[#E7DCCB]">{value || "—"}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-[10px] text-[#777168]">Bank account number and PAN are never shown here. Sales exclude cancelled orders.</p>
          </section>

          <section className={panel}>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Products added by this seller</p>
                <p className="mt-1 text-xs text-[#8F887E]">Submitted from the seller account {seller.loginEmail || "(not linked)"}. {detail.products.length} total.</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-[10px] uppercase tracking-wider text-[#8F887E]">
                  Search
                  <input className={`${input} mt-1`} value={productQuery} onChange={(e) => setProductQuery(e.target.value)} placeholder="Title or SKU" />
                </label>
                <label className="text-[10px] uppercase tracking-wider text-[#8F887E]">
                  Status
                  <select className={`${input} mt-1`} value={productFilter} onChange={(e) => setProductFilter(e.target.value)}>
                    <option value="ALL">All products</option>
                    <option value="PENDING_APPROVAL">Waiting approval</option>
                    <option value="ACTIVE">Live</option>
                    <option value="DRAFT">Needs changes</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-xs">
                <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]">
                  <tr><th className="pb-2 pr-6">Sr. No.</th><th className="pb-2 pr-6">Product</th><th className="pb-2 pr-6">Category</th><th className="pb-2 pr-6">SKUs</th><th className="pb-2 pr-6 text-right">Stock</th><th className="pb-2 pr-6 text-right">Price</th><th className="pb-2 pr-6 text-right">Cost</th><th className="pb-2 pr-6">Photos</th><th className="pb-2 pr-6">Status</th><th className="pb-2 pr-6">Added</th><th className="pb-2 pr-6">Actions</th></tr>
                </thead>
                <tbody>
                  {visibleProducts.map((p, index) => (
                    <tr key={p.id} className="border-t border-white/10 align-top">
                      <td className="py-2 pr-6 tabular-nums text-[#A7A198]">{index + 1}</td>
                      <td className="py-2 pr-6 text-[#E7DCCB]">{p.title}{p.reviewNote && <span className="block text-[10px] text-rose-300">Note: {p.reviewNote}</span>}</td>
                      <td className="py-2 pr-6 text-[#A7A198]">{p.category || "—"}</td>
                      <td className="py-2 pr-6 text-[10px] text-[#A7A198]">{p.skus.slice(0, 3).join(", ")}{p.skuCount > 3 ? ` +${p.skuCount - 3}` : ""}</td>
                      <td className="py-2 pr-6 text-right tabular-nums">{p.stock}</td>
                      <td className="py-2 pr-6 text-right tabular-nums">{inr(p.price)}</td>
                      <td className="py-2 pr-6 text-right tabular-nums text-[#A7A198]">{inr(p.sellerCostPrice)}</td>
                      <td className="py-2 pr-6 tabular-nums">{p.mediaCount}</td>
                      <td className={`py-2 ${STATUS_TONE[p.status] ?? ""}`}>{STATUS_LABEL[p.status] ?? p.status}</td>
                      <td className="py-2 pr-6 text-[#A7A198]">{date(p.createdAt)}</td>
                      <td className="py-2 pr-6">
                        <div className="flex flex-col gap-1.5">
                          {p.status === "PENDING_APPROVAL" && (
                            <>
                              <button type="button" disabled={busy} className={button} onClick={() => productAction(p, "approve")}>Approve</button>
                              <input className={input} placeholder="Reason to send back" value={rejectNotes[p.id] ?? ""} onChange={(e) => setRejectNotes({ ...rejectNotes, [p.id]: e.target.value })} />
                              <button type="button" disabled={busy} className={button} onClick={() => productAction(p, "reject")}>Send back</button>
                            </>
                          )}
                          {p.status === "ACTIVE" && <button type="button" disabled={busy} className={button} onClick={() => productAction(p, "archive")}>Archive</button>}
                          {p.status === "ARCHIVED" && <button type="button" disabled={busy} className={button} onClick={() => productAction(p, "restore")}>Restore</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visibleProducts.length && <p className="py-6 text-center text-sm text-[#777168]">No products in this view.</p>}
            </div>
          </section>

          <section className={panel}>
            <p className="mb-4 text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Activity log</p>
            {detail.activity.length ? (
              <ol className="divide-y divide-white/10 text-xs">
                {detail.activity.map((entry, index) => {
                  const note = entry.after && typeof entry.after === "object" && "note" in entry.after && (entry.after as { note?: string | null }).note ? String((entry.after as { note?: string }).note) : "";
                  return (
                    <li key={`${entry.createdAt}-${index}`} className="grid gap-1 py-2.5 sm:grid-cols-[160px_1fr_200px]">
                      <span className="text-[#8F887E]">{dateTime(entry.createdAt)}</span>
                      <span className="text-[#E7DCCB]">{ACTION_LABEL[entry.action] ?? entry.action}{note ? ` — ${note}` : ""}</span>
                      <span className="text-[#777168]">{entry.actor}</span>
                    </li>
                  );
                })}
              </ol>
            ) : <p className="text-sm text-[#777168]">No actions recorded yet.</p>}
          </section>
        </>
      )}
    </div>
  );
}
