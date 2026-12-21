"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";

type Address = {
  id: string;
  label: string;
  contactName: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
};

type Seller = {
  id: string;
  name: string;
  businessName: string | null;
  status: string;
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: number;
  pickupAddresses: Address[];
};

type Product = {
  id: string;
  title: string;
  slug: string;
  price: number;
  status: string;
  sellerId: string | null;
  pickupAddressId: string | null;
  sellerCostPrice: number | "";
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: number | "";
};

type Assignment = {
  sellerId: string;
  pickupAddressId: string;
  sellerCostPrice: string;
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: string;
};

const inputClass = "w-full rounded-xl border border-white/15 bg-[#111110] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#A7A198]";

export default function SellerProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [assignments, setAssignments] = useState<Record<string, Assignment>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/seller-products", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Could not load products.");

      setProducts(data.products);
      setSellers(data.sellers);

      const next: Record<string, Assignment> = {};
      for (const product of data.products as Product[]) {
        const seller = (data.sellers as Seller[]).find((item) => item.id === product.sellerId);
        next[product.id] = {
          sellerId: product.sellerId || "",
          pickupAddressId: product.pickupAddressId || "",
          sellerCostPrice: product.sellerCostPrice === "" ? "" : String(product.sellerCostPrice),
          commissionType: product.commissionType || seller?.commissionType || "PERCENTAGE",
          commissionValue: product.commissionValue === "" ? String(seller?.commissionValue ?? 0) : String(product.commissionValue),
        };
      }
      setAssignments(next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load products.");
    } finally {
      setLoading(false);
    }
  }, []);

  useAdminLive(load);
  useEffect(() => { void load(); }, [load]);

  const activeSellers = useMemo(() => sellers.filter((seller) => seller.status === "ACTIVE"), [sellers]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch = !query || product.title.toLowerCase().includes(query) || product.slug.toLowerCase().includes(query);
      const assigned = Boolean(product.sellerId && product.pickupAddressId);
      return matchesSearch && (filter === "ALL" || (filter === "ASSIGNED" ? assigned : !assigned));
    });
  }, [products, search, filter]);

  function update(productId: string, patch: Partial<Assignment>) {
    setAssignments((current) => {
      const previous = current[productId] ?? {
        sellerId: "",
        pickupAddressId: "",
        sellerCostPrice: "",
        commissionType: "PERCENTAGE" as const,
        commissionValue: "",
      };

      return {
        ...current,
        [productId]: { ...previous, ...patch },
      };
    });
  }

  function chooseSeller(productId: string, sellerId: string) {
    const seller = activeSellers.find((item) => item.id === sellerId);
    update(productId, {
      sellerId,
      pickupAddressId: "",
      commissionType: seller?.commissionType || "PERCENTAGE",
      commissionValue: String(seller?.commissionValue ?? 0),
    });
  }

  async function save(product: Product) {
    const assignment = assignments[product.id];
    if (!assignment?.sellerId || !assignment.pickupAddressId) {
      setMessage("Select both seller and pickup address.");
      return;
    }
    if (assignment.sellerCostPrice.trim() === "" || Number(assignment.sellerCostPrice) <= 0) {
      setMessage("Enter the actual seller cost price.");
      return;
    }
    if (assignment.commissionValue.trim() === "" || Number(assignment.commissionValue) < 0) {
      setMessage("Enter a valid commission value.");
      return;
    }

    setSavingId(product.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/seller-products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          sellerId: assignment.sellerId,
          pickupAddressId: assignment.pickupAddressId,
          sellerCostPrice: Number(assignment.sellerCostPrice),
          commissionType: assignment.commissionType,
          commissionValue: Number(assignment.commissionValue),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Could not save assignment.");

      setProducts((current) => current.map((item) => item.id === product.id ? {
        ...item,
        sellerId: data.product.sellerId,
        pickupAddressId: data.product.pickupAddressId,
        sellerCostPrice: data.product.sellerCostPrice,
        commissionType: data.product.commissionType,
        commissionValue: data.product.commissionValue,
      } : item));
      setMessage(`Saved seller and pickup mapping for "${product.title}".`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save assignment.");
    } finally {
      setSavingId(null);
    }
  }

  const assignedCount = products.filter((product) => product.sellerId && product.pickupAddressId).length;

  return (
    <main className="mx-auto min-h-screen max-w-[1600px] space-y-8 bg-transparent px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-300">JEEVA / ADMIN</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Product–Seller Mapping</h1>
          <p className="mt-2 text-sm text-[#8F887E]">Assign each product to its seller and exact dispatch location.</p>
        </header>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#111110] p-4"><p className="text-xs text-[#8F887E]">Total products</p><p className="mt-1 text-2xl font-semibold">{products.length}</p></div>
          <div className="rounded-2xl border border-white/10 bg-[#111110] p-4"><p className="text-xs text-[#8F887E]">Assigned products</p><p className="mt-1 text-2xl font-semibold">{assignedCount}</p></div>
          <div className="rounded-2xl border border-white/10 bg-[#111110] p-4"><p className="text-xs text-[#8F887E]">Pending assignment</p><p className="mt-1 text-2xl font-semibold">{products.length - assignedCount}</p></div>
        </div>

        {message && <div className="rounded-xl border border-white/10 bg-[#111110] px-4 py-3 text-sm">{message}</div>}

        <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#111110] p-4 sm:flex-row">
          <input className={inputClass} placeholder="Search product name or slug..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className={inputClass + " sm:max-w-56"} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="ALL">All products</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="UNASSIGNED">Not assigned</option>
          </select>
          <button type="button" className="rounded-xl border border-white/15 px-4 py-2 text-sm" onClick={() => void load()}>Refresh</button>
        </section>

        {loading ? <div className="rounded-2xl bg-[#111110] p-8 text-sm text-[#8F887E]">Loading products...</div> : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#111110] p-10 text-center text-sm text-[#8F887E]">No matching products.</div>
        ) : filtered.map((product) => {
          const assignment = assignments[product.id] || {
            sellerId: "", pickupAddressId: "", sellerCostPrice: "", commissionType: "PERCENTAGE" as const, commissionValue: "0",
          };
          const selectedSeller = activeSellers.find((seller) => seller.id === assignment.sellerId);
          const addresses = selectedSeller?.pickupAddresses || [];

          return (
            <article key={product.id} className="rounded-2xl border border-white/10 bg-[#111110] p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{product.title}</h2>
                  <p className="mt-1 text-xs text-[#8F887E]">{product.slug} · {product.status}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#8F887E]">Customer listing price</p>
                  <p className="font-semibold">₹{product.price.toLocaleString("en-IN")}</p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className={labelClass}>Seller *</label>
                  <select className={inputClass} value={assignment.sellerId} onChange={(e) => chooseSeller(product.id, e.target.value)}>
                    <option value="">Select active seller</option>
                    {activeSellers.map((seller) => <option key={seller.id} value={seller.id}>{seller.name}{seller.businessName ? ` — ${seller.businessName}` : ""}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Pickup address *</label>
                  <select className={inputClass} value={assignment.pickupAddressId} disabled={!selectedSeller} onChange={(e) => update(product.id, { pickupAddressId: e.target.value })}>
                    <option value="">Select seller pickup address</option>
                    {addresses.map((address) => <option key={address.id} value={address.id}>{address.label}{address.isDefault ? " (Default)" : ""} — {address.city}</option>)}
                  </select>
                  {selectedSeller && addresses.length === 0 && <p className="mt-1 text-xs text-rose-300">This seller has no active pickup address. Add one in Seller Management.</p>}
                </div>
                <div>
                  <label className={labelClass}>Actual seller cost price (₹) *</label>
                  <input type="number" min="0" step="0.01" className={inputClass} value={assignment.sellerCostPrice} onChange={(e) => update(product.id, { sellerCostPrice: e.target.value })} placeholder="Enter actual cost" />
                </div>
                <div>
                  <label className={labelClass}>Commission type *</label>
                  <select className={inputClass} value={assignment.commissionType} onChange={(e) => update(product.id, { commissionType: e.target.value as Assignment["commissionType"] })}>
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED">Fixed amount (₹ per unit)</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Commission value *</label>
                  <input type="number" min="0" step="0.01" max={assignment.commissionType === "PERCENTAGE" ? 100 : undefined} className={inputClass} value={assignment.commissionValue} onChange={(e) => update(product.id, { commissionValue: e.target.value })} />
                </div>
                <div className="flex items-end">
                  <button type="button" disabled={savingId === product.id || !assignment.sellerId || !assignment.pickupAddressId} onClick={() => void save(product)} className="w-full rounded-xl bg-[#B99A68] px-4 py-3 text-sm font-semibold text-[#111110] hover:bg-[#D9BD8D] disabled:opacity-40">
                    {savingId === product.id ? "Saving..." : "Save product mapping"}
                  </button>
                </div>
              </div>
              <p className="mt-3 text-xs text-[#8F887E]">Seller and pickup information is internal and must never be displayed on the customer storefront.</p>
            </article>
          );
        })}
      </div>
    </main>
  );
}

