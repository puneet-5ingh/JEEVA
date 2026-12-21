"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  imageUrl: string | null;
  bannerUrl: string | null;
  heroTitle: string | null;
  heroDescription: string | null;
  displayType: string;
  animationStyle: string;
  sortOrder: number;
  isActive: boolean;
  children?: Category[];
  _count?: {
    products: number;
    children: number;
  };
};

type FormState = {
  name: string;
  slug: string;
  description: string;
  parentId: string;
  imageUrl: string;
  bannerUrl: string;
  heroTitle: string;
  heroDescription: string;
  displayType: string;
  animationStyle: string;
  sortOrder: string;
  isActive: boolean;
};

const DISPLAY_TYPES = [
  { value: "GRID", label: "Standard Grid", description: "Classic product grid layout" },
  { value: "HANGER", label: "Hanger Display", description: "For clothing and wearable products" },
  { value: "FLOATING", label: "Floating Display", description: "Floating product presentation" },
  { value: "ROOM", label: "Room / Lifestyle", description: "Lifestyle and room-style presentation" },
  { value: "SHELF", label: "Shelf Display", description: "Organised shelf-style presentation" },
  { value: "EDITORIAL", label: "Editorial", description: "Large editorial product presentation" },
];

const ANIMATION_STYLES = [
  { value: "NONE", label: "No animation" },
  { value: "SWING", label: "Swing" },
  { value: "FLOAT", label: "Float" },
  { value: "FADE", label: "Fade" },
  { value: "REVEAL", label: "Reveal" },
];

const EMPTY_FORM: FormState = {
  name: "",
  slug: "",
  description: "",
  parentId: "",
  imageUrl: "",
  bannerUrl: "",
  heroTitle: "",
  heroDescription: "",
  displayType: "GRID",
  animationStyle: "FADE",
  sortOrder: "0",
  isActive: true,
};

const inputClass =
  "mt-2 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm text-white outline-none transition focus:border-amber-500";

const labelClass = "block text-sm font-medium text-neutral-300";

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState<"image" | "banner" | null>(null);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/categories", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load categories.");
      }

      setCategories(Array.isArray(data.categories) ? data.categories : []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useAdminLive(loadCategories);
  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function startCreate(parentId = "") {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      parentId,
    });
    setMessage("");
    setError("");
  }

  function startEdit(category: Category) {
    setEditingId(category.id);
    setForm({
      name: category.name,
      slug: category.slug,
      description: category.description ?? "",
      parentId: category.parentId ?? "",
      imageUrl: category.imageUrl ?? "",
      bannerUrl: category.bannerUrl ?? "",
      heroTitle: category.heroTitle ?? "",
      heroDescription: category.heroDescription ?? "",
      displayType: category.displayType || "GRID",
      animationStyle: category.animationStyle || "FADE",
      sortOrder: String(category.sortOrder ?? 0),
      isActive: category.isActive,
    });
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const name = form.name.trim();
    const slug = slugify(form.slug || name);

    if (!name) {
      setError("Category name is required.");
      setSaving(false);
      return;
    }

    const payload = {
      name,
      slug,
      description: form.description,
      parentId: form.parentId || null,
      imageUrl: form.imageUrl || null,
      bannerUrl: form.bannerUrl || null,
      heroTitle: form.heroTitle,
      heroDescription: form.heroDescription,
      displayType: form.displayType,
      animationStyle: form.animationStyle,
      sortOrder: Number(form.sortOrder),
      isActive: form.isActive,
    };

    try {
      const response = await fetch(
        editingId
          ? `/api/admin/categories/${encodeURIComponent(editingId)}`
          : "/api/admin/categories",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save category.");
      }

      setMessage(editingId ? "Category updated successfully." : "Category created successfully.");
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadCategories();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function runBulkAction(action: "ACTIVATE" | "DEACTIVATE") {
    if (!selectedIds.length) return;
    const label = action === "ACTIVATE" ? "activate" : "deactivate";
    if (!window.confirm(`${label} ${selectedIds.length} selected categories?`)) return;
    setBulkBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/admin/categories/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: selectedIds, action }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Bulk update failed.");
      setMessage(`${data.updated} categories updated.`); setSelectedIds([]); await loadCategories();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBulkBusy(false); }
  }

  async function toggleActive(category: Category) {
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/categories/${encodeURIComponent(category.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !category.isActive }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to update category.");
      }

      setMessage(
        `${category.name} ${category.isActive ? "deactivated" : "activated"}.`,
      );

      await loadCategories();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  const allCategories = categories;
  const rootCategories = categories.filter((category) => !category.parentId);
  const totalSubcategories = categories.filter((category) => Boolean(category.parentId)).length;
  const activeCount = categories.filter((category) => category.isActive).length;
  const productCount = categories.reduce(
    (total, category) => total + (category._count?.products ?? 0),
    0,
  );
  const normalizedSearch = search.trim().toLowerCase();
  const matchesSearch = (category: Category) => !normalizedSearch || category.name.toLowerCase().includes(normalizedSearch) || category.slug.toLowerCase().includes(normalizedSearch);
  const matchesVisibility = (category: Category) => activeFilter === "ALL" || (activeFilter === "ACTIVE" ? category.isActive : !category.isActive);
  const matchesCategory = (category: Category) => matchesSearch(category) && matchesVisibility(category);
  const visibleRootCategories = rootCategories.filter((category) => matchesCategory(category) || categories.some((child) => child.parentId === category.id && matchesCategory(child)));
  const visibleIds = categories.filter(matchesCategory).map((category) => category.id);

  return (
    <main className="min-h-screen bg-[#090909] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px] space-y-8">
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-[10px] uppercase tracking-[0.24em] text-[#B99A68]">
              JEEVA · Catalogue Control
            </p>
            <h1 className="mt-3 font-display text-3xl tracking-tight sm:text-4xl">
              Category Manager
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-neutral-400">
              Organise every department, create subcategories and control how
              products appear in the JEEVA storefront.
            </p>
          </div>

          <button
            type="button"
            onClick={() => startCreate()}
            className="border border-[#B99A68]/40 px-5 py-3 text-xs uppercase tracking-[0.14em] text-[#E7C990] transition hover:border-[#E7C990]"
          >
            + Create category
          </button>
        </header>

        <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${allCategories.length - activeCount ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
          <span>{allCategories.length - activeCount ? `${allCategories.length - activeCount} categories hidden from the storefront` : "Every category is visible on the storefront"}</span>
          <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · catalogue</span>
        </section>

        <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
          <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Catalogue brief · live</p>
          <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
            {allCategories.length} categories · {rootCategories.length} departments · {totalSubcategories} subcategories · {activeCount} active · {productCount} products linked.
          </p>
        </section>

        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="font-display text-2xl">Category tiles</h2>
            <span className="text-[10px] uppercase tracking-widest text-[#777168]">Live counts</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Total categories", value: allCategories.length, hint: "Every department and subcategory" },
              { label: "Main departments", value: rootCategories.length, hint: "Top-level storefront sections" },
              { label: "Subcategories", value: totalSubcategories, hint: "Nested under a department" },
              { label: "Active categories", value: activeCount, hint: "Visible on the storefront" },
            ].map((item) => (
              <div key={item.label} className="border border-[#B99A68]/20 bg-[#111110] p-4">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">{item.label}</p>
                <p className="mt-2 font-display text-2xl tabular-nums text-[#F5F0E7]">{item.value}</p>
                <p className="mt-2 text-[11px] text-[#777168]">{item.hint}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(380px,0.85fr)]">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">Store departments</h2>
                <p className="mt-1 text-sm text-neutral-500">
                  {productCount} products linked to categories
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadCategories()}
                className="rounded-lg border border-neutral-700 px-3 py-2 text-xs text-neutral-300 hover:bg-neutral-800"
              >
                Refresh
              </button>
            </div>

            <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_180px]">
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search category name or URL slug…" className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm text-white outline-none focus:border-amber-500" />
              <select value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)} className="rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm text-white"><option value="ALL">All visibility</option><option value="ACTIVE">Active only</option><option value="INACTIVE">Inactive only</option></select>
            </div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
              <label className="flex items-center gap-2 text-xs text-neutral-300"><input type="checkbox" checked={visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id))} onChange={(event) => setSelectedIds(event.target.checked ? Array.from(new Set([...selectedIds, ...visibleIds])).slice(0, 100) : selectedIds.filter((id) => !visibleIds.includes(id)))} /> Select filtered ({visibleIds.length})</label>
              <span className="text-xs text-neutral-500">{selectedIds.length} selected · max 100</span>
              <div className="flex gap-2"><button type="button" disabled={!selectedIds.length || bulkBusy} onClick={() => void runBulkAction("ACTIVATE")} className="rounded-lg border border-emerald-800 px-3 py-2 text-xs text-emerald-300 disabled:opacity-40">Activate</button><button type="button" disabled={!selectedIds.length || bulkBusy} onClick={() => void runBulkAction("DEACTIVATE")} className="rounded-lg border border-neutral-700 px-3 py-2 text-xs text-neutral-300 disabled:opacity-40">Deactivate</button></div>
            </div>
            {loading ? (
              <div className="border border-[#B99A68]/20 bg-[#111110] p-8 text-sm text-neutral-400">
                Loading categories...
              </div>
            ) : visibleRootCategories.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-neutral-700 p-8 text-center">
                <p className="text-neutral-300">No categories found.</p>
                <button
                  type="button"
                  onClick={() => startCreate()}
                  className="mt-4 text-sm text-amber-400 hover:text-amber-300"
                >
                  Create your first category
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleRootCategories.map((category, index) => {
                  const children = categories.filter(
                    (item) => item.parentId === category.id && (matchesCategory(item) || (matchesSearch(category) && matchesVisibility(item))),
                  );

                  return (
                    <article
                      key={category.id}
                      className="overflow-hidden border border-[#B99A68]/20 bg-[#111110]"
                    >
                      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <input aria-label={`Select ${category.name}`} type="checkbox" checked={selectedIds.includes(category.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? (current.length < 100 ? [...current, category.id] : current) : current.filter((id) => id !== category.id))} className="h-4 w-4 accent-amber-500" />
                            <span className="tabular-nums text-xs text-[#777168]">#{index + 1}</span>
                            <h3 className="font-semibold">{category.name}</h3>
                            <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${
                              category.isActive
                                ? "bg-emerald-950 text-emerald-400"
                                : "bg-neutral-800 text-neutral-400"
                            }`}>
                              {category.isActive ? "ACTIVE" : "INACTIVE"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-neutral-500">
                            /{category.slug} · {category._count?.products ?? 0} linked products
                          </p>
                          <p className="mt-2 text-xs text-neutral-400">
                            {category.displayType} · {category.animationStyle}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => startCreate(category.id)}
                            className="rounded-lg border border-neutral-700 px-3 py-2 text-xs hover:bg-neutral-800"
                          >
                            + Subcategory
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(category)}
                            className="rounded-lg border border-amber-700/60 px-3 py-2 text-xs text-amber-400 hover:bg-amber-950/40"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleActive(category)}
                            className="rounded-lg border border-neutral-700 px-3 py-2 text-xs text-neutral-300 hover:bg-neutral-800"
                          >
                            {category.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </div>

                      {children.length > 0 && (
                        <div className="border-t border-neutral-800 bg-neutral-950/50 px-5 py-3">
                          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                            Subcategories · {children.length}
                          </p>
                          <div className="space-y-2">
                            {children.map((child) => (
                              <div
                                key={child.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800 px-3 py-3"
                              >
                                <div className="flex items-start gap-2">
                                  <input aria-label={`Select ${child.name}`} type="checkbox" checked={selectedIds.includes(child.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? (current.length < 100 ? [...current, child.id] : current) : current.filter((id) => id !== child.id))} className="mt-1 h-4 w-4 accent-amber-500" />
                                  <div><p className="text-sm font-medium">{child.name}</p>
                                  <p className="mt-1 text-xs text-neutral-500">
                                    /{child.slug} · {child._count?.products ?? 0} products
                                  </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className={`text-[10px] ${
                                    child.isActive ? "text-emerald-400" : "text-neutral-500"
                                  }`}>
                                    {child.isActive ? "ACTIVE" : "INACTIVE"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => startEdit(child)}
                                    className="rounded-lg border border-neutral-700 px-3 py-2 text-xs hover:bg-neutral-800"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void toggleActive(child)}
                                    className="rounded-lg border border-neutral-700 px-3 py-2 text-xs hover:bg-neutral-800"
                                  >
                                    {child.isActive ? "Deactivate" : "Activate"}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          <section className="h-fit border border-[#B99A68]/20 bg-[#111110] p-5 sm:p-6">
            <div className="mb-6 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-500">
                  Catalogue setup
                </p>
                <h2 className="mt-2 text-xl font-semibold">
                  {editingId ? "Edit category" : "Create category"}
                </h2>
                <p className="mt-1 text-xs text-neutral-500">
                  {editingId ? "Update department settings." : "Add a new department or subcategory."}
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={() => startCreate()}
                  className="text-xs text-neutral-400 hover:text-white"
                >
                  Cancel edit
                </button>
              )}
            </div>

            {error && (
              <div role="alert" className="mb-4 rounded-xl border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
                {error}
              </div>
            )}

            {message && (
              <div role="status" className="mb-4 rounded-xl border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-300">
                {message}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <label className={labelClass}>
                Category name *
                <input
                  className={inputClass}
                  value={form.name}
                  onChange={(event) => {
                    const name = event.target.value;
                    setForm((current) => ({
                      ...current,
                      name,
                      slug: editingId ? current.slug : slugify(name),
                    }));
                  }}
                  placeholder="e.g. Electronics"
                  required
                />
              </label>

              <label className={labelClass}>
                URL slug
                <input
                  className={inputClass}
                  value={form.slug}
                  onChange={(event) => updateField("slug", slugify(event.target.value))}
                  placeholder="electronics"
                />
              </label>

              <label className={labelClass}>
                Parent department
                <select
                  className={inputClass}
                  value={form.parentId}
                  onChange={(event) => updateField("parentId", event.target.value)}
                >
                  <option value="">Main department (no parent)</option>
                  {rootCategories
                    .filter((category) => category.id !== editingId)
                    .map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                </select>
              </label>

              <label className={labelClass}>
                Description
                <textarea
                  className={inputClass}
                  rows={3}
                  value={form.description}
                  onChange={(event) => updateField("description", event.target.value)}
                  placeholder="Describe this department..."
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Display template
                  <select
                    className={inputClass}
                    value={form.displayType}
                    onChange={(event) => updateField("displayType", event.target.value)}
                  >
                    {DISPLAY_TYPES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <span className="mt-2 block text-xs font-normal text-neutral-500">
                    {DISPLAY_TYPES.find((item) => item.value === form.displayType)?.description}
                  </span>
                </label>

                <label className={labelClass}>
                  Animation style
                  <select
                    className={inputClass}
                    value={form.animationStyle}
                    onChange={(event) => updateField("animationStyle", event.target.value)}
                  >
                    {ANIMATION_STYLES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <span className="mt-2 block text-xs font-normal text-neutral-500">
                    Continuous product animation must still be limited to New Arrival products.
                  </span>
                </label>
              </div>

              <label className={labelClass}>
                Category image URL
                <input className={inputClass} type="url" value={form.imageUrl} onChange={(event) => updateField("imageUrl", event.target.value)} placeholder="https://..." />
              </label>
              <label className={labelClass}>
                Upload category image (JPG / PNG / WebP · max 10 MB)
                <input className={inputClass} type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingMedia !== null} onChange={async (event) => {
                  const file = event.target.files?.[0]; event.target.value = "";
                  if (!file) return;
                  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) { setError("Choose a JPG, PNG or WebP image up to 10 MB."); return; }
                  setUploadingMedia("image"); setError("");
                  try {
                    const body = new FormData(); body.append("file", file); body.append("mediaType", "IMAGE");
                    const response = await fetch("/api/admin/media/upload", { method: "POST", body });
                    const data = await response.json();
                    if (!response.ok || !data.url) throw new Error(data.error || "Category image upload failed.");
                    updateField("imageUrl", data.url); setMessage("Category image uploaded.");
                  } catch (reason) { setError(reason instanceof Error ? reason.message : "Image upload failed."); }
                  finally { setUploadingMedia(null); }
                }} />
              </label>
              {form.imageUrl && <img src={form.imageUrl} alt="Category image preview" className="h-32 w-32 rounded-xl border border-neutral-700 object-cover" />}

              <label className={labelClass}>
                Banner image URL
                <input className={inputClass} type="url" value={form.bannerUrl} onChange={(event) => updateField("bannerUrl", event.target.value)} placeholder="https://..." />
              </label>
              <label className={labelClass}>
                Upload category banner (JPG / PNG / WebP · max 10 MB)
                <input className={inputClass} type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingMedia !== null} onChange={async (event) => {
                  const file = event.target.files?.[0]; event.target.value = "";
                  if (!file) return;
                  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) { setError("Choose a JPG, PNG or WebP image up to 10 MB."); return; }
                  setUploadingMedia("banner"); setError("");
                  try {
                    const body = new FormData(); body.append("file", file); body.append("mediaType", "IMAGE");
                    const response = await fetch("/api/admin/media/upload", { method: "POST", body });
                    const data = await response.json();
                    if (!response.ok || !data.url) throw new Error(data.error || "Category banner upload failed.");
                    updateField("bannerUrl", data.url); setMessage("Category banner uploaded.");
                  } catch (reason) { setError(reason instanceof Error ? reason.message : "Banner upload failed."); }
                  finally { setUploadingMedia(null); }
                }} />
              </label>
              {form.bannerUrl && <img src={form.bannerUrl} alt="Category banner preview" className="aspect-[16/5] w-full rounded-xl border border-neutral-700 object-cover" />}
              {uploadingMedia && <p className="text-xs text-amber-300">Uploading category {uploadingMedia}…</p>}

              <label className={labelClass}>
                Hero title
                <input
                  className={inputClass}
                  value={form.heroTitle}
                  onChange={(event) => updateField("heroTitle", event.target.value)}
                  placeholder="Optional storefront heading"
                />
              </label>

              <label className={labelClass}>
                Hero description
                <textarea
                  className={inputClass}
                  rows={2}
                  value={form.heroDescription}
                  onChange={(event) => updateField("heroDescription", event.target.value)}
                  placeholder="Optional storefront introduction"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Sort order
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    max="100000"
                    value={form.sortOrder}
                    onChange={(event) => updateField("sortOrder", event.target.value)}
                  />
                </label>

                <label className="flex items-center gap-3 self-end rounded-xl border border-neutral-800 px-4 py-3 text-sm text-neutral-300">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(event) => updateField("isActive", event.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                  Active on storefront
                </label>
              </div>

              <button
                type="submit"
                disabled={saving || uploadingMedia !== null}
                className="w-full rounded-xl bg-amber-500 px-5 py-3.5 text-sm font-semibold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save category changes"
                    : "Create category"}
              </button>
            </form>
          </section>
        </section>
      </div>
    </main>
  );
}
