"use client";

import { useEffect, useMemo, useState } from "react";

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  parent: { id: string; name: string } | null;
  imageUrl: string | null;
  bannerUrl: string | null;
  heroTitle: string | null;
  heroDescription: string | null;
  displayType: string;
  animationStyle: string;
  sortOrder: number;
  isActive: boolean;
  _count: { products: number; children: number };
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

const emptyForm: FormState = {
  name: "", slug: "", description: "", parentId: "", imageUrl: "",
  bannerUrl: "", heroTitle: "", heroDescription: "",
  displayType: "GRID", animationStyle: "FADE", sortOrder: "0", isActive: true,
};

const inputClass = "mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const labelClass = "block text-[10px] uppercase tracking-[0.18em] text-[#B99A68]";

export default function CategoryManager() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadCategories() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/categories", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load categories.");
      setCategories(result.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load categories.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadCategories(); }, []);

  const parentOptions = useMemo(
    () => categories.filter((category) => category.id !== editingId && category.isActive),
    [categories, editingId],
  );

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function editCategory(category: Category) {
    setEditingId(category.id);
    setForm({
      name: category.name,
      slug: category.slug,
      description: category.description || "",
      parentId: category.parentId || "",
      imageUrl: category.imageUrl || "",
      bannerUrl: category.bannerUrl || "",
      heroTitle: category.heroTitle || "",
      heroDescription: category.heroDescription || "",
      displayType: category.displayType,
      animationStyle: category.animationStyle,
      sortOrder: String(category.sortOrder),
      isActive: category.isActive,
    });
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setNotice("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        editingId ? `/api/admin/categories/${editingId}` : "/api/admin/categories",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            parentId: form.parentId || null,
            sortOrder: Number(form.sortOrder),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save category.");

      setNotice(editingId ? "Category updated successfully." : "Category created successfully.");
      resetForm();
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(category: Category) {
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/categories/${category.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !category.isActive }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update category.");
      setNotice(`${category.name} ${category.isActive ? "deactivated" : "activated"}.`);
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update category.");
    }
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="border border-[#B99A68]/25 bg-[#111111] p-5 sm:p-7">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">
              {editingId ? "Edit existing category" : "Create new category"}
            </p>
            <h2 className="mt-2 font-display text-2xl">
              {editingId ? "Update category" : "Category details"}
            </h2>
          </div>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs text-[#D9BD8D] underline">
              Cancel edit
            </button>
          )}
        </div>

        {error && <p role="alert" className="mb-4 border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p role="status" className="mb-4 border border-emerald-700/30 bg-emerald-950/20 p-3 text-sm text-emerald-300">{notice}</p>}

        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>Category name
              <input required maxLength={100} className={inputClass} value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="e.g. Clothing" />
            </label>
            <label className={labelClass}>URL slug
              <input maxLength={120} className={inputClass} value={form.slug} onChange={(e) => update("slug", e.target.value)} placeholder="e.g. clothing (auto from name if blank)" />
            </label>
          </div>

          <label className={labelClass}>Parent category
            <select className={inputClass} value={form.parentId} onChange={(e) => update("parentId", e.target.value)}>
              <option value="">None — main category</option>
              {parentOptions.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>

          <label className={labelClass}>Description
            <textarea rows={3} maxLength={2000} className={inputClass} value={form.description} onChange={(e) => update("description", e.target.value)} placeholder="Describe this category..." />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>Category image URL
              <input type="url" className={inputClass} value={form.imageUrl} onChange={(e) => update("imageUrl", e.target.value)} placeholder="https://..." />
            </label>
            <label className={labelClass}>Banner image URL
              <input type="url" className={inputClass} value={form.bannerUrl} onChange={(e) => update("bannerUrl", e.target.value)} placeholder="https://..." />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>Hero heading
              <input maxLength={160} className={inputClass} value={form.heroTitle} onChange={(e) => update("heroTitle", e.target.value)} placeholder="Discover the collection" />
            </label>
            <label className={labelClass}>Sort order
              <input type="number" min="0" max="100000" className={inputClass} value={form.sortOrder} onChange={(e) => update("sortOrder", e.target.value)} />
            </label>
          </div>

          <label className={labelClass}>Hero description
            <textarea rows={2} maxLength={1000} className={inputClass} value={form.heroDescription} onChange={(e) => update("heroDescription", e.target.value)} placeholder="Short introduction shown on the category page..." />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>Display template
              <select className={inputClass} value={form.displayType} onChange={(e) => update("displayType", e.target.value)}>
                <option value="GRID">GRID — Standard product grid</option>
                <option value="HANGER">HANGER — Hanging clothes</option>
                <option value="FLOATING">FLOATING — Floating product display</option>
                <option value="ROOM">ROOM — Room / lifestyle scene</option>
                <option value="SHELF">SHELF — Shelf display</option>
                <option value="EDITORIAL">EDITORIAL — Magazine layout</option>
              </select>
            </label>
            <label className={labelClass}>Animation
              <select className={inputClass} value={form.animationStyle} onChange={(e) => update("animationStyle", e.target.value)}>
                <option value="NONE">NONE — No animation</option>
                <option value="SWING">SWING — Gentle swing</option>
                <option value="FLOAT">FLOAT — Floating motion</option>
                <option value="FADE">FADE — Fade in</option>
                <option value="REVEAL">REVEAL — Scroll reveal</option>
              </select>
            </label>
          </div>

          <label className="flex items-center gap-3 text-sm text-[#D9BD8D]">
            <input type="checkbox" checked={form.isActive} onChange={(e) => update("isActive", e.target.checked)} />
            Category is active
          </label>

          <button disabled={saving} className="w-full bg-[#B99A68] px-6 py-4 text-xs font-semibold uppercase tracking-[0.2em] text-black transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? "Saving..." : editingId ? "Update category" : "Create category"}
          </button>
        </form>
      </section>

      <section>
        <div className="mb-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Store structure</p>
            <h2 className="mt-2 font-display text-2xl">Categories</h2>
          </div>
          <span className="text-xs text-[#A7A198]">{categories.length} total</span>
        </div>

        {loading ? (
          <div className="border border-[#B99A68]/20 bg-[#111111] p-8 text-sm text-[#A7A198]">Loading categories...</div>
        ) : categories.length === 0 ? (
          <div className="border border-[#B99A68]/20 bg-[#111111] p-8 text-sm text-[#A7A198]">No categories yet. Create your first main category.</div>
        ) : (
          <div className="space-y-3">
            {categories.map((category) => (
              <article key={category.id} className="border border-[#B99A68]/20 bg-[#111111] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium text-[#F5F0E7]">{category.name}</h3>
                      <span className={`text-[9px] uppercase tracking-wider ${category.isActive ? "text-emerald-400" : "text-red-300"}`}>
                        {category.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-1 break-all text-xs text-[#827B71]">/{category.slug}</p>
                    {category.parent && <p className="mt-2 text-xs text-[#B99A68]">↳ Subcategory of {category.parent.name}</p>}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => editCategory(category)} className="border border-[#B99A68]/40 px-3 py-2 text-[10px] uppercase tracking-wider text-[#D9BD8D] hover:border-[#B99A68]">Edit</button>
                    <button type="button" onClick={() => toggleActive(category)} className="border border-[#B99A68]/20 px-3 py-2 text-[10px] uppercase tracking-wider text-[#A7A198] hover:text-white">
                      {category.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-[#B99A68]/10 pt-3 text-[10px] uppercase tracking-wider text-[#A7A198]">
                  <span>Template: {category.displayType}</span>
                  <span>Animation: {category.animationStyle}</span>
                  <span>Products: {category._count.products}</span>
                  <span>Subcategories: {category._count.children}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}