"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";

type Variant = {
  id?: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  lowStockThreshold: string;
  isActive: boolean;
};

type Product = {
  id: string;
  title: string;
  slug: string;
  description: string;
  specsText: string;
  categoryId: string;
  brandId: string | null;
  gender: string;
  hsnCode: string | null;
  tags: string[];
  price: string;
  compareAtPrice: string | null;
  taxRate: string;
  weightGrams: number;
  status: string;
  isFeatured: boolean;
  isTrending: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  badge: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  specs?: Record<string, unknown>;
  category: { id: string; name: string };
  brand: { id: string; name: string } | null;
  media: { type: "IMAGE" | "VIDEO"; url: string; alt: string; sortOrder?: number }[];
  sellerId: string | null;
  pickupAddressId: string | null;
  sellerCostPrice: string | number | null;
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: string | number | null;
  variants: {
    id: string;
    sku: string;
    size: string | null;
    colorName: string | null;
    colorHex: string | null;
    price: string | null;
    compareAtPrice: string | null;
    stock: number;
    lowStockThreshold: number;
    isActive: boolean;
  }[];
};

type PickupAddress = {
  id: string;
  sellerId: string;
  label: string;
  contactName: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
  isActive: boolean;
};

type Seller = {
  id: string;
  name: string;
  businessName: string | null;
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: string | number | null;
  status: string;
  pickupAddresses: PickupAddress[];
};

type Category = { id: string; name: string; parentId: string | null };
type Brand = { id: string; name: string };

type FormState = {
  title: string;
  slug: string;
  description: string;
  specsText: string;
  categoryId: string;
  brandId: string;
  gender: string;
  hsnCode: string;
  tags: string;
  price: string;
  compareAtPrice: string;
  taxRate: string;
  weightGrams: string;
  status: string;
  isFeatured: boolean;
  isTrending: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  badge: string;
  metaTitle: string;
  metaDescription: string;
  imageUrls: string;
  videoUrls: string;
  sellerId: string;
  pickupAddressId: string;
  sellerCostPrice: string;
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: string;
  variants: Variant[];
};

const emptyVariant = (): Variant => ({
  sku: "",
  size: "",
  colorName: "",
  colorHex: "",
  price: "",
  compareAtPrice: "",
  stock: "0",
  lowStockThreshold: "5",
  isActive: true,
});

const createEmptyForm = (): FormState => ({
  title: "",
  slug: "",
  description: "",
  specsText: "",
  categoryId: "",
  brandId: "",
  gender: "UNISEX",
  hsnCode: "",
  tags: "",
  price: "",
  compareAtPrice: "",
  taxRate: "0",
  weightGrams: "400",
  status: "DRAFT",
  isFeatured: false,
  isTrending: false,
  isNewArrival: false,
  isBestSeller: false,
  badge: "",
  metaTitle: "",
  metaDescription: "",
  imageUrls: "",
  videoUrls: "",
  sellerId: "",
  pickupAddressId: "",
  sellerCostPrice: "",
  commissionType: "PERCENTAGE",
  commissionValue: "",
  variants: [emptyVariant()],
});

const inputClass =
  "mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";

const labelClass =
  "block text-[10px] uppercase tracking-[0.18em] text-[#B99A68]";

const buttonClass =
  "border border-[#B99A68]/40 px-4 py-2 text-xs uppercase tracking-wider text-[#D9BD8D] transition hover:border-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-50";

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function money(value: string | number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function getErrorMessage(value: unknown, fallback: string) {
  return value instanceof Error ? value.message : fallback;
}

function validWebUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export default function ProductManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [form, setForm] = useState<FormState>(createEmptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [variantSizeOptions, setVariantSizeOptions] = useState("");
  const [variantColorOptions, setVariantColorOptions] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [supplierFilter, setSupplierFilter] = useState("ALL");
  const [stockFilter, setStockFilter] = useState("ALL");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadingVideos, setUploadingVideos] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadProducts(showLoader = true) {
    if (showLoader) setLoading(true);

    try {
      const [productsResponse, sellersResponse] = await Promise.all([
        fetch("/api/admin/products", { cache: "no-store" }),
        fetch("/api/admin/sellers", { cache: "no-store" }),
      ]);

      const [result, sellerResult] = await Promise.all([
        productsResponse.json(),
        sellersResponse.json(),
      ]);

      if (!productsResponse.ok) {
        throw new Error(result.error || "Could not load products.");
      }

      if (!sellersResponse.ok || !Array.isArray(sellerResult.sellers)) {
        throw new Error(sellerResult.error || "Could not load suppliers and pickup addresses.");
      }

      setProducts(Array.isArray(result.products) ? result.products : []);
      setCategories(Array.isArray(result.categories) ? result.categories : []);
      setBrands(Array.isArray(result.brands) ? result.brands : []);
      setSellers(sellerResult.sellers);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err, "Could not load products."));
    } finally {
      if (showLoader) setLoading(false);
    }
  }

  useEffect(() => {
    void loadProducts();
  }, []);

  useEffect(() => {
    function handleOpenProductForm() {
      setEditingId(null);
      setSlugManuallyEdited(false);
      setForm(createEmptyForm());
      setIsFormOpen(true);
      setError("");
      setNotice("");
      window.requestAnimationFrame(() => {
        document.getElementById("product-form-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    window.addEventListener("jeeva:open-product-form", handleOpenProductForm);
    return () => window.removeEventListener("jeeva:open-product-form", handleOpenProductForm);
  }, []);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !term ||
        product.title.toLowerCase().includes(term) ||
        product.slug.toLowerCase().includes(term) ||
        product.variants.some((variant) =>
          variant.sku.toLowerCase().includes(term),
        );

      const matchesStatus = statusFilter === "ALL" || product.status === statusFilter;
      const matchesCategory = categoryFilter === "ALL" || product.categoryId === categoryFilter;
      const matchesSupplier = supplierFilter === "ALL" || product.sellerId === supplierFilter;
      const activeVariants = product.variants.filter((variant) => variant.isActive);
      const stock = activeVariants.reduce((sum, variant) => sum + variant.stock, 0);
      const matchesStock = stockFilter === "ALL" || (stockFilter === "OUT" ? stock === 0 : stockFilter === "LOW" ? activeVariants.some((variant) => variant.stock <= variant.lowStockThreshold) : stock > 0 && !activeVariants.some((variant) => variant.stock <= variant.lowStockThreshold));
      return matchesSearch && matchesStatus && matchesCategory && matchesSupplier && matchesStock;
    });
  }, [products, search, statusFilter, categoryFilter, supplierFilter, stockFilter]);

  const statistics = useMemo(() => {
    const active = products.filter((product) => product.status === "ACTIVE");
    const drafts = products.filter((product) => product.status === "DRAFT");
    const archived = products.filter((product) => product.status === "ARCHIVED");

    const activeVariants = products.flatMap((product) =>
      product.variants.filter((variant) => variant.isActive),
    );

    const totalStock = activeVariants.reduce(
      (total, variant) => total + variant.stock,
      0,
    );

    const lowStock = activeVariants.filter(
      (variant) => variant.stock <= variant.lowStockThreshold,
    ).length;

    return {
      total: products.length,
      active: active.length,
      drafts: drafts.length,
      archived: archived.length,
      totalStock,
      lowStock,
    };
  }, [products]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function generateVariantMatrix() {
    const sizes = [...new Map(variantSizeOptions.split(",").map((value) => value.trim()).filter(Boolean).map((value) => [value.toLowerCase(), value])).values()];
    const colors = [...new Map(variantColorOptions.split(",").map((value) => value.trim()).filter(Boolean).map((value) => [value.toLowerCase(), value])).values()];
    if (!sizes.length && !colors.length) {
      setError("Enter at least one size or colour to generate variants.");
      return;
    }
    const combinations = (sizes.length ? sizes : [""]).flatMap((size) =>
      (colors.length ? colors : [""]).map((color) => ({ size, color })),
    );
    const baseVariants = form.variants.length === 1 && !form.variants[0]?.id && !form.variants[0]?.sku.trim()
      ? []
      : form.variants;
    const currentKeys = new Set(baseVariants.map((item) => (item.size.trim().toLowerCase() + "|" + item.colorName.trim().toLowerCase())));
    const pending = combinations.filter((item) => !currentKeys.has(item.size.toLowerCase() + "|" + item.color.toLowerCase()));
    if (baseVariants.length + pending.length > 100) {
      setError("A product can have at most 100 variants. Reduce the size/colour combinations.");
      return;
    }
    const usedSkus = new Set(baseVariants.map((item) => item.sku.trim().toLowerCase()));
    const generated = pending.map(({ size, color }) => {
      const base = [slugify(form.title) || "product", size && slugify(size), color && slugify(color)].filter(Boolean).join("-").toUpperCase();
      let sku = base;
      let suffix = 2;
      while (usedSkus.has(sku.toLowerCase())) sku = base + "-" + suffix++;
      usedSkus.add(sku.toLowerCase());
      return { ...emptyVariant(), sku, size, colorName: color };
    });
    if (!generated.length) {
      setNotice("All entered size/colour combinations already exist.");
      setError("");
      return;
    }
    setForm((previous) => ({ ...previous, variants: [...baseVariants, ...generated] }));
    setNotice(generated.length + " variant combination(s) generated. Review SKUs and stock before saving.");
    setError("");
  }

  function updateVariant(index: number, key: keyof Variant, value: string) {
    setForm((previous) => ({
      ...previous,
      variants: previous.variants.map((variant, currentIndex) =>
        currentIndex === index
          ? { ...variant, [key]: value }
          : variant,
      ),
    }));
  }

  function editProduct(product: Product) {
    setEditingId(product.id);
    setSlugManuallyEdited(false);
    setIsFormOpen(true);

    setForm({
      title: product.title,
      slug: product.slug,
      description: product.description,
      specsText: Object.entries(product.specs || {}).map(([key, value]) => key + ": " + String(value)).join("\n"),
      categoryId: product.categoryId,
      brandId: product.brandId || "",
      gender: product.gender,
      hsnCode: product.hsnCode || "",
      tags: product.tags.join(", "),
      price: String(product.price),
      compareAtPrice: product.compareAtPrice
        ? String(product.compareAtPrice)
        : "",
      taxRate: String(product.taxRate),
      weightGrams: String(product.weightGrams),
      status: product.status,
      isFeatured: product.isFeatured,
      isTrending: product.isTrending,
      isNewArrival: product.isNewArrival,
      isBestSeller: product.isBestSeller,
      badge: product.badge || "",
      metaTitle: product.metaTitle || "",
      metaDescription: product.metaDescription || "",
      imageUrls: product.media.filter((item) => item.type === "IMAGE").map((item) => item.url).join("\n"),
      videoUrls: product.media.filter((item) => item.type === "VIDEO").map((item) => item.url).join("\n"),
      sellerId: product.sellerId || "",
      pickupAddressId: product.pickupAddressId || "",
      sellerCostPrice: product.sellerCostPrice == null ? "" : String(product.sellerCostPrice),
      commissionType: product.commissionType || "PERCENTAGE",
      commissionValue: product.commissionValue == null ? "" : String(product.commissionValue),
      variants: product.variants.map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        size: variant.size || "",
        colorName: variant.colorName || "",
        colorHex: variant.colorHex || "",
        price: variant.price ? String(variant.price) : "",
        compareAtPrice: variant.compareAtPrice
          ? String(variant.compareAtPrice)
          : "",
        stock: String(variant.stock),
        lowStockThreshold: String(variant.lowStockThreshold),
        isActive: variant.isActive,
      })),
    });

    setError("");
    setNotice("");
    window.requestAnimationFrame(() => {
      document.getElementById("product-form-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function resetForm(clearMessages = true) {
    setEditingId(null);
    setSlugManuallyEdited(false);
    setIsFormOpen(false);
    setForm(createEmptyForm());

    if (clearMessages) {
      setError("");
      setNotice("");
    }
  }

  function validateForm() {
    if (!form.title.trim()) return "Product title is required.";
    if (!form.description.trim()) return "Product description is required.";
    if (form.compareAtPrice && Number(form.compareAtPrice) < Number(form.price)) return "Compare-at price must be greater than or equal to selling price.";
    if (!form.categoryId) return "Please select a category.";
    if (!form.sellerId) return "Please select the supplier for this product.";
    if (!form.pickupAddressId) return "Please select a pickup address belonging to this supplier.";
    if (!form.sellerCostPrice || !Number.isFinite(Number(form.sellerCostPrice)) || Number(form.sellerCostPrice) <= 0) {
      return "Enter a valid supplier cost price greater than zero.";
    }
    if (form.commissionValue.trim() !== "") {
      const commission = Number(form.commissionValue);
      if (!Number.isFinite(commission) || commission < 0 ||
          (form.commissionType === "PERCENTAGE" && commission > 100)) {
        return "Enter a valid commission. Percentage commission cannot exceed 100%.";
      }
    }

    const price = Number(form.price);
    const compareAtPrice = form.compareAtPrice
      ? Number(form.compareAtPrice)
      : null;
    const taxRate = Number(form.taxRate);
    const weight = Number(form.weightGrams);

    if (!Number.isFinite(price) || price <= 0) {
      return "Selling price must be greater than zero.";
    }

    if (
      compareAtPrice !== null &&
      (!Number.isFinite(compareAtPrice) || compareAtPrice < 0)
    ) {
      return "Please enter a valid compare-at price.";
    }

    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
      return "Tax rate must be between 0 and 100.";
    }

    if (!Number.isInteger(weight) || weight < 1) {
      return "Product weight must be at least 1 gram.";
    }

    const skuValues = form.variants
      .map((variant) => variant.sku.trim().toLowerCase())
      .filter(Boolean);

    if (new Set(skuValues).size !== skuValues.length) {
      return "Each variant must have a unique SKU.";
    }

    for (const [index, variant] of form.variants.entries()) {

      if (!variant.sku.trim()) {
        return `SKU is required for variant ${index + 1}.`;
      }

      const stock = Number(variant.stock);
      const threshold = Number(variant.lowStockThreshold);

      if (!Number.isInteger(stock) || stock < 0) {
        return `Variant ${index + 1}: stock must be a non-negative whole number.`;
      }

      if (!Number.isInteger(threshold) || threshold < 0) {
        return `Variant ${index + 1}: low-stock threshold must be a non-negative whole number.`;
      }

      if (variant.price && (!Number.isFinite(Number(variant.price)) || Number(variant.price) <= 0)) {
        return `Variant ${index + 1}: enter a valid price override.`;
      }

      if (
        variant.compareAtPrice &&
        (!Number.isFinite(Number(variant.compareAtPrice)) ||
          Number(variant.compareAtPrice) < 0)
      ) {
        return `Variant ${index + 1}: enter a valid compare-at price.`;
      }

      if (variant.colorHex && !/^#[0-9a-fA-F]{6}$/.test(variant.colorHex)) {
        return `Variant ${index + 1}: colour hex must look like #000000.`;
      }
    }

    const imageUrls = form.imageUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
    const videoUrls = form.videoUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
    if (imageUrls.length > 20) return "Maximum 20 product images are allowed.";
    if (videoUrls.length > 5) return "Maximum 5 product videos are allowed.";
    if ([...imageUrls, ...videoUrls].some((url) => !validWebUrl(url))) return "Every media URL must use HTTP or HTTPS.";

    return "";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      setNotice("");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const imageMedia = form.imageUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean).map((url, index) => ({ type: "IMAGE" as const, url, alt: form.title.trim(), sortOrder: index }));
      const videoMedia = form.videoUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean).map((url, index) => ({ type: "VIDEO" as const, url, alt: form.title.trim() + " product video", sortOrder: imageMedia.length + index }));
      const media = [...imageMedia, ...videoMedia];

      const variants = form.variants.map((variant) => ({
        ...variant,
        isActive: variant.isActive,
        sku: variant.sku.trim(),
        size: variant.size.trim(),
        colorName: variant.colorName.trim(),
        colorHex: variant.colorHex.trim(),
        price: variant.price || "",
        compareAtPrice: variant.compareAtPrice || "",
        stock: Number(variant.stock),
        lowStockThreshold: Number(variant.lowStockThreshold),
      }));

      const specs = Object.fromEntries(form.specsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
        const separator = line.indexOf(":");
        if (separator < 1) throw new Error("Product specifications must use one Label: Value per line.");
        return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
      }).filter(([key, value]) => key && value));
      if (Object.keys(specs).length > 30) throw new Error("Maximum 30 product specifications are allowed.");
      const payload = {
        ...form,
        specs,
        title: form.title.trim(),
        slug: form.slug.trim() || slugify(form.title),
        description: form.description.trim(),
        brandId: form.brandId || null,
        hsnCode: form.hsnCode.trim() || null,
        tags: form.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        media,
        images: imageMedia.map((item) => item.url),
        variants,
        sellerId: form.sellerId,
        pickupAddressId: form.pickupAddressId,
        sellerCostPrice: Number(form.sellerCostPrice),
        commissionType: form.commissionType,
        commissionValue: form.commissionValue.trim() === "" ? null : Number(form.commissionValue),
        price: form.price,
        compareAtPrice: form.compareAtPrice || null,
        taxRate: Number(form.taxRate),
        weightGrams: Number(form.weightGrams),
        badge: form.badge.trim() || null,
        metaTitle: form.metaTitle.trim() || null,
        metaDescription: form.metaDescription.trim() || null,
      };

      const response = await fetch(
        editingId
          ? `/api/admin/products/${editingId}`
          : "/api/admin/products",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save product.");
      }

      const successMessage = editingId
        ? "Product updated successfully."
        : "Product created successfully.";

      resetForm(false);
      setNotice(successMessage);
      await loadProducts(false);
    } catch (err) {
      setError(getErrorMessage(err, "Something went wrong while saving."));
    } finally {
      setSaving(false);
    }
  }

  async function adjustStock(variant: Variant) {
    if (!variant.id) { setError("Save the product before adjusting this new variant's stock."); return; }
    const rawDelta = window.prompt("Stock change for " + variant.sku + " (use +5 to add, -2 to remove):");
    if (rawDelta === null) return;
    const delta = Number(rawDelta);
    if (!Number.isInteger(delta) || delta === 0) { setError("Enter a non-zero whole-number stock change."); return; }
    const note = window.prompt("Reason for this stock adjustment:");
    if (!note?.trim()) { setError("A reason is required for stock adjustment."); return; }
    try {
      const response = await fetch("/api/admin/inventory/adjust", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ variantId: variant.id, delta, note: note.trim() }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Stock adjustment failed.");
      setForm((previous) => ({ ...previous, variants: previous.variants.map((item) => item.id === variant.id ? { ...item, stock: String(result.variant.stock) } : item) }));
      setNotice("Stock updated. New quantity: " + result.variant.stock);
      await loadProducts(false);
    } catch (err) { setError(getErrorMessage(err, "Stock adjustment failed.")); }
  }

  async function showStockHistory(variant: Variant) {
    if (!variant.id) return;
    try {
      const response = await fetch("/api/admin/inventory/adjust?variantId=" + encodeURIComponent(variant.id), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load stock history.");
      const rows = (result.movements || []).map((item: { delta: number; reason: string; createdAt: string }) => {
        const noteRow = (result.notes || []).find((entry: { after: { delta?: number; note?: string } | null }) => entry.after?.delta === item.delta);
        return (item.delta > 0 ? "+" : "") + item.delta + " · " + item.reason + " · " + new Date(item.createdAt).toLocaleString() + (noteRow?.after?.note ? " · " + noteRow.after.note : "");
      });
      window.alert(rows.length ? rows.join("\\n") : "No stock movements recorded yet.");
    } catch (err) { setError(getErrorMessage(err, "Could not load stock history.")); }
  }

  function exportCatalogueCsv() {
    const rows = selectedProductIds.length ? products.filter((product) => selectedProductIds.includes(product.id)) : filteredProducts;
    const escapeCell = (value: unknown) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
    const header = ["Product ID", "Title", "Slug", "Category", "Brand", "Status", "Selling price INR", "Compare at INR", "Supplier cost INR", "Stock", "Active variants", "SKUs", "Supplier ID", "Pickup address ID"];
    const data = rows.map((product) => [
      product.id, product.title, product.slug, product.category?.name, product.brand?.name ?? "",
      product.status, product.price, product.compareAtPrice ?? "", product.sellerCostPrice ?? "",
      product.variants.filter((variant) => variant.isActive).reduce((sum, variant) => sum + variant.stock, 0),
      product.variants.filter((variant) => variant.isActive).length,
      product.variants.map((variant) => variant.sku).join(" | "), product.sellerId ?? "", product.pickupAddressId ?? "",
    ]);
    const csv = [header, ...data].map((row) => row.map(escapeCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = "jeeva-product-catalogue.csv"; link.click();
    URL.revokeObjectURL(url);
  }

  async function runBulkAction(action: "PUBLISH" | "DRAFT" | "ARCHIVE") {
    if (!selectedProductIds.length) return;
    const label = action === "PUBLISH" ? "publish" : action === "DRAFT" ? "move to draft" : "archive";
    if (!window.confirm(`${label} ${selectedProductIds.length} selected product(s)?`)) return;
    setBulkBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/products/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: selectedProductIds, action }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Bulk update failed.");
      setNotice(`${result.updated} product(s) updated.`); setSelectedProductIds([]); await loadProducts(false);
    } catch (err) { setError(getErrorMessage(err, "Bulk update failed.")); }
    finally { setBulkBusy(false); }
  }

  async function setProductVisibility(product: Product) {
    const action = product.status === "ACTIVE" ? "DRAFT" : "PUBLISH";
    const nextLabel = action === "PUBLISH" ? "activate" : "deactivate";
    if (!window.confirm(nextLabel + ' "' + product.title + '"? ' + (action === "DRAFT" ? "It will be hidden from the storefront." : "It will become visible on the storefront if its listing is eligible."))) return;
    setBulkBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/products/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [product.id], action }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || ("Could not " + nextLabel + " product."));
      setNotice('"' + product.title + '" ' + (action === "PUBLISH" ? "activated" : "deactivated") + " successfully.");
      setSelectedProductIds((current) => current.filter((id) => id !== product.id));
      await loadProducts(false);
    } catch (err) {
      setError(getErrorMessage(err, "Could not " + nextLabel + " product."));
    } finally {
      setBulkBusy(false);
    }
  }

  const selectedSeller = sellers.find((seller) => seller.id === form.sellerId);
  const availablePickupAddresses = (selectedSeller?.pickupAddresses ?? [])
    .filter((address) => address.isActive);

  const statCards = [
    { label: "Total products", value: statistics.total, onClick: () => { setStatusFilter("ALL"); setStockFilter("ALL"); } },
    { label: "Active products", value: statistics.active, onClick: () => { setStatusFilter("ACTIVE"); setStockFilter("ALL"); } },
    { label: "Draft products", value: statistics.drafts, onClick: () => { setStatusFilter("DRAFT"); setStockFilter("ALL"); } },
    { label: "Archived products", value: statistics.archived, onClick: () => { setStatusFilter("ARCHIVED"); setStockFilter("ALL"); } },
    { label: "Total available stock", value: statistics.totalStock, onClick: () => { setStatusFilter("ALL"); setStockFilter("IN"); } },
    { label: "Low-stock variants", value: statistics.lowStock, onClick: () => { setStatusFilter("ALL"); setStockFilter("LOW"); } },
  ];

  return (
    <div className="space-y-8">
      <section id="product-overview" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {statCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className="group border border-[#B99A68]/25 bg-[#111111] p-5 text-left transition hover:border-[#D9BD8D]/70 hover:bg-[#171512] focus:outline-none focus:ring-2 focus:ring-[#B99A68]"
            title={`Filter catalogue by ${card.label.toLowerCase()}`}
          >
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#A7A198]">{card.label}</p>
            <p className="mt-3 font-display text-3xl text-[#D9BD8D]">{card.value.toLocaleString("en-IN")}</p>
            <p className="mt-2 text-[9px] uppercase tracking-wider text-[#8F887E] group-hover:text-[#D9BD8D]">Click to filter catalogue ↗</p>
          </button>
        ))}
      </section>

      <div className={`grid gap-8 ${isFormOpen ? "xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]" : "grid-cols-1"}`}>
        {isFormOpen && (
        <section id="product-form-panel" className="order-2 scroll-mt-6 border border-[#B99A68]/25 bg-[#111111] p-5 sm:p-7 xl:order-1">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">
                {editingId ? "Edit product" : "Create product"}
              </p>
              <h2 className="mt-2 font-display text-2xl">
                {editingId ? "Update product details" : "Product details"}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => resetForm()}
              className={buttonClass}
            >
              Close form
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mb-4 border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300"
            >
              {error}
            </p>
          )}

          {notice && (
            <p
              role="status"
              className="mb-4 border border-emerald-700/30 bg-emerald-950/20 p-3 text-sm text-emerald-300"
            >
              {notice}
            </p>
          )}

          <div className="mb-5 border border-[#B99A68]/20 bg-[#090909] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-[.18em] text-[#D9BD8D]">Product listing checklist</h3>
            <p className="mt-2 text-xs leading-5 text-[#A7A198]">A complete listing reduces customer confusion and returns. Add a clear title, accurate description, real product photos, a short demonstration video, useful specifications, correct variant stock and delivery weight. Never add claims or material details you have not verified.</p>
            <div className="mt-3 grid gap-2 text-xs text-[#A7A198] sm:grid-cols-2">
              <p><strong className="text-[#E8D8BD]">Title:</strong> helps customers and search engines identify the item.</p>
              <p><strong className="text-[#E8D8BD]">Description:</strong> explains fit, use, benefits and what is included.</p>
              <p><strong className="text-[#E8D8BD]">Photos & video:</strong> show appearance, texture, scale and movement.</p>
              <p><strong className="text-[#E8D8BD]">Specifications:</strong> answer size, fabric, care and dimension questions.</p>
              <p><strong className="text-[#E8D8BD]">Variants & stock:</strong> prevent wrong-size sales and overselling.</p>
              <p><strong className="text-[#E8D8BD]">Weight & HSN/tax:</strong> support shipping and tax records.</p>
            </div>
          </div>
          <form id="product-form" onSubmit={submit} className="space-y-5">
            <section className="grid gap-4 border border-[#B99A68]/25 bg-[#090909] p-4 lg:grid-cols-[minmax(0,1fr)_240px]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Live storefront preview</p>
                <h3 className="mt-2 font-display text-xl text-[#F5F0E7]">{form.title.trim() || "Your product title"}</h3>
                <p className="mt-1 text-xs text-[#8F887E]">{categories.find((item) => item.id === form.categoryId)?.name || "Choose a category"} · {form.gender}</p>
                <div className="mt-3 flex flex-wrap items-baseline gap-2">
                  <span className="text-lg text-[#D9BD8D]">{form.price ? money(form.price) : "₹—"}</span>
                  {form.compareAtPrice && Number(form.compareAtPrice) >= Number(form.price) && <span className="text-xs text-[#8F887E] line-through">{money(form.compareAtPrice)}</span>}
                  {form.badge.trim() && <span className="border border-[#B99A68]/40 px-2 py-1 text-[9px] uppercase tracking-wider text-[#D9BD8D]">{form.badge.trim()}</span>}
                </div>
                <p className="mt-2 line-clamp-3 text-xs leading-5 text-[#A7A198]">{form.description.trim() || "Your product description will appear here as you type."}</p>
                <p className="mt-3 text-[10px] text-[#8F887E]">{form.variants.filter((item) => item.isActive).length} active variants · {form.variants.filter((item) => item.isActive).reduce((sum, item) => sum + (Number(item.stock) || 0), 0)} units in stock</p>
              </div>
              <div className="grid grid-cols-3 gap-2 lg:grid-cols-2">
                {form.imageUrls.split(/\\r?\\n/).map((url) => url.trim()).filter(Boolean).slice(0, 4).map((url, index) => (
                  <div key={url + index} className={`relative overflow-hidden border border-[#B99A68]/20 bg-[#111] ${index === 0 ? "col-span-2 row-span-2 aspect-square lg:col-span-2" : "aspect-square"}`}>
                    <img src={url} alt={form.title.trim() || "Product preview"} className="h-full w-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-black/75 p-1">
                      <button type="button" disabled={index === 0} onClick={() => { const urls = form.imageUrls.split(/\\r?\\n/).map((v) => v.trim()).filter(Boolean); const current = urls[index] ?? ""; const previous = urls[index - 1] ?? ""; urls[index - 1] = current; urls[index] = previous; update("imageUrls", urls.join("\\n")); }} className="text-[9px] text-white disabled:opacity-30">←</button>
                      <button type="button" onClick={() => update("imageUrls", form.imageUrls.split(/\\r?\\n/).map((v) => v.trim()).filter(Boolean).filter((_, i) => i !== index).join("\\n"))} className="text-[9px] text-rose-200">Remove</button>
                      <button type="button" disabled={index === form.imageUrls.split(/\\r?\\n/).map((v) => v.trim()).filter(Boolean).length - 1} onClick={() => { const urls = form.imageUrls.split(/\\r?\\n/).map((v) => v.trim()).filter(Boolean); const current = urls[index] ?? ""; const next = urls[index + 1] ?? ""; urls[index] = next; urls[index + 1] = current; update("imageUrls", urls.join("\\n")); }} className="text-[9px] text-white disabled:opacity-30">→</button>
                    </div>
                  </div>
                ))}
                {form.imageUrls.split(/\\r?\\n/).map((v) => v.trim()).filter(Boolean).length === 0 && <div className="col-span-3 flex aspect-square items-center justify-center border border-dashed border-[#B99A68]/30 text-center text-xs text-[#8F887E] lg:col-span-2">Upload product photos to preview the listing.</div>}
              </div>
            </section>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                Product title
                <input
                  required
                  maxLength={180}
                  className={inputClass}
                  value={form.title}
                  onChange={(event) => {
                    const title = event.target.value;
                    setForm((previous) => ({ ...previous, title, slug: slugManuallyEdited ? previous.slug : slugify(title) }));
                  }}
                  placeholder="Product name"
                />
              </label>

              <label className={labelClass}>
                URL slug
                <input
                  maxLength={160}
                  className={inputClass}
                  value={form.slug}
                  onChange={(event) => { setSlugManuallyEdited(true); update("slug", event.target.value); }}
                  placeholder={form.title ? slugify(form.title) : "Auto-generated if blank"}
                />
              </label>
            </div>

            <label className={labelClass}>
              Description
              <textarea
                required
                rows={4}
                maxLength={10000}
                className={inputClass}
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                placeholder="Describe the product, its features and details..."
              />
            </label>

            <label className={`${labelClass} mt-4`}>
              Product specifications (one Label: Value per line)
              <textarea rows={4} maxLength={3000} className={inputClass} value={form.specsText} onChange={(event) => update("specsText", event.target.value)} placeholder={"Fabric: 100% cotton\nFit: Oversized\nCare: Machine wash cold\nCountry of origin: India"} />
            </label>
            <p className="text-xs leading-5 text-[#8F887E]">Specifications answer practical buying questions and appear on the product page. Add only accurate, product-specific facts such as fabric, fit, dimensions, care, material and origin.</p>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                Category
                <select
                  required
                  className={inputClass}
                  value={form.categoryId}
                  onChange={(event) => update("categoryId", event.target.value)}
                >
                  <option value="">Select category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.parentId ? "— " : ""}
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className={labelClass}>
                Brand
                <select
                  className={inputClass}
                  value={form.brandId}
                  onChange={(event) => update("brandId", event.target.value)}
                >
                  <option value="">No brand</option>
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="border-t border-[#B99A68]/20 pt-5">
              <h3 className="mb-4 font-display text-xl">Supplier & fulfilment</h3>
              <p className="mb-4 text-xs leading-5 text-[#8F887E]">
                These details are for JEEVA administration and fulfilment only.
                Customers will not see supplier identity or pickup address.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Supplier
                  <select
                    required
                    className={inputClass}
                    value={form.sellerId}
                    onChange={(event) => {
                      const nextSellerId = event.target.value;
                      const nextSeller = sellers.find((seller) => seller.id === nextSellerId);
                      const defaultAddress = nextSeller?.pickupAddresses.find(
                        (address) => address.isActive && address.isDefault,
                      );
                      const firstAddress = nextSeller?.pickupAddresses.find(
                        (address) => address.isActive,
                      );
                      setForm((previous) => ({
                        ...previous,
                        sellerId: nextSellerId,
                        pickupAddressId: defaultAddress?.id || firstAddress?.id || "",
                        commissionType: nextSeller?.commissionType || "PERCENTAGE",
                        commissionValue: nextSeller?.commissionValue == null
                          ? ""
                          : String(nextSeller.commissionValue),
                      }));
                    }}
                  >
                    <option value="">Select supplier</option>
                    {sellers.filter((seller) => seller.status === "ACTIVE").map((seller) => (
                      <option key={seller.id} value={seller.id}>
                        {seller.businessName || seller.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={labelClass}>
                  Pickup address
                  <select
                    required
                    className={inputClass}
                    value={form.pickupAddressId}
                    onChange={(event) => update("pickupAddressId", event.target.value)}
                    disabled={!form.sellerId}
                  >
                    <option value="">Select pickup address</option>
                    {availablePickupAddresses.map((address) => (
                      <option key={address.id} value={address.id}>
                        {address.label} — {address.city}, {address.pincode}
                        {address.isDefault ? " (Default)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {sellers.filter((seller) => seller.status === "ACTIVE").length === 0 && (
                <p className="mt-3 text-xs text-amber-300">
                  No active suppliers are available. Create or activate a supplier in Seller Management first.
                  <a href="/admin/sellers" className="ml-2 underline">Open Seller Management</a>
                </p>
              )}

              {form.sellerId && availablePickupAddresses.length === 0 && (
                <p className="mt-3 text-xs text-amber-300">
                  This supplier has no active pickup address. Add one in Seller Management before saving.
                  <a href="/admin/sellers" className="ml-2 underline">Manage pickup addresses</a>
                </p>
              )}

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <label className={labelClass}>
                  Supplier cost price (INR)
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    className={inputClass}
                    value={form.sellerCostPrice}
                    onChange={(event) => update("sellerCostPrice", event.target.value)}
                    placeholder="Actual supplier cost"
                  />
                </label>

                <label className={labelClass}>
                  Commission type
                  <select
                    className={inputClass}
                    value={form.commissionType}
                    onChange={(event) => update("commissionType", event.target.value as "PERCENTAGE" | "FIXED")}
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED">Fixed amount (INR)</option>
                  </select>
                </label>

                <label className={labelClass}>
                  Commission value
                  <input
                    type="number"
                    min="0"
                    max={form.commissionType === "PERCENTAGE" ? "100" : undefined}
                    step="0.01"
                    className={inputClass}
                    value={form.commissionValue}
                    onChange={(event) => update("commissionValue", event.target.value)}
                    placeholder="Blank = supplier default"
                  />
                </label>
              </div>
              <p className="mt-2 text-xs text-[#8F887E]">
                Customer selling price is entered separately below. A blank commission value uses the supplier&apos;s configured default.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className={labelClass}>
                Selling price (INR)
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  className={inputClass}
                  value={form.price}
                  onChange={(event) => update("price", event.target.value)}
                />
              </label>

              <label className={labelClass}>
                Compare-at price
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputClass}
                  value={form.compareAtPrice}
                  onChange={(event) =>
                    update("compareAtPrice", event.target.value)
                  }
                />
              </label>

              <label className={labelClass}>
                Tax rate (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  className={inputClass}
                  value={form.taxRate}
                  onChange={(event) => update("taxRate", event.target.value)}
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className={labelClass}>
                Gender
                <select
                  className={inputClass}
                  value={form.gender}
                  onChange={(event) => update("gender", event.target.value)}
                >
                  <option value="UNISEX">Unisex</option>
                  <option value="MEN">Men</option>
                  <option value="WOMEN">Women</option>
                </select>
              </label>

              <label className={labelClass}>
                HSN code
                <input
                  className={inputClass}
                  value={form.hsnCode}
                  onChange={(event) => update("hsnCode", event.target.value)}
                />
              </label>

              <label className={labelClass}>
                Weight (grams)
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  className={inputClass}
                  value={form.weightGrams}
                  onChange={(event) =>
                    update("weightGrams", event.target.value)
                  }
                />
              </label>
            </div>

            <label className={labelClass}>
              Tags (comma separated)
              <input
                className={inputClass}
                value={form.tags}
                onChange={(event) => update("tags", event.target.value)}
                placeholder="summer, premium, casual"
              />
            </label>

            <div className="border-t border-[#B99A68]/20 pt-5">
              <h3 className="mb-3 font-display text-xl">Product images</h3>

              <label className={labelClass}>
                Image URLs — one HTTP or HTTPS URL per line
                <textarea
                  rows={4}
                  className={inputClass}
                  value={form.imageUrls}
                  onChange={(event) => update("imageUrls", event.target.value)}
                  placeholder={"https://example.com/front.jpg\nhttps://example.com/back.jpg"}
                />
              </label>

              <label className={`${labelClass} mt-4 block`}>
                Upload JPG/PNG from computer (max 10 MB each)
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadingImages || uploadingVideos || saving} className={inputClass} onChange={async (event) => {
                  const files = Array.from(event.target.files || []); event.target.value = "";
                  if (!files.length) return;
                  const existing = form.imageUrls.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
                  if (existing.length + files.length > 20) { setError("Maximum 20 images allowed."); return; }
                  setUploadingImages(true); setError("");
                  try {
                    const urls: string[] = [];
                    for (const file of files) {
                      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error(file.name + ": JPG/PNG/WebP up to 10 MB only.");
                      const data = new FormData(); data.append("file", file); data.append("mediaType", "IMAGE");
                      const response = await fetch("/api/admin/media/upload", { method: "POST", body: data });
                      const result = await response.json();
                      if (!response.ok || !result.url) throw new Error(result.error || "Image upload failed.");
                      urls.push(result.url);
                    }
                    update("imageUrls", [...existing, ...urls].join("\n")); setNotice(urls.length + " image(s) uploaded.");
                  } catch (err) { setError(getErrorMessage(err, "Image upload failed.")); }
                  finally { setUploadingImages(false); }
                }} />
              </label>
              {uploadingImages && <p className="mt-2 text-xs text-[#D9BD8D]">Uploading images securely…</p>}
              <p className="mt-2 text-xs leading-5 text-[#8F887E]">Upload product photos directly. Use a clean front image first, then back, side, fabric and detail shots.</p>
              <label className={`${labelClass} mt-5 block`}>
                Product video URLs — one HTTP or HTTPS URL per line
                <textarea rows={2} className={inputClass} value={form.videoUrls} onChange={(event) => update("videoUrls", event.target.value)} placeholder="https://.../product-demo.mp4" />
              </label>
              <label className={`${labelClass} mt-3 block`}>
                Upload MP4 / WebM / MOV videos (max 100 MB each, up to 5)
                <input type="file" accept="video/mp4,video/webm,video/quicktime" multiple disabled={uploadingVideos || uploadingImages || saving} className={inputClass} onChange={async (event) => {
                  const files = Array.from(event.target.files || []); event.target.value = "";
                  if (!files.length) return;
                  const existing = form.videoUrls.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
                  if (existing.length + files.length > 5) { setError("Maximum 5 product videos allowed."); return; }
                  setUploadingVideos(true); setError("");
                  try {
                    const urls: string[] = [];
                    for (const file of files) {
                      if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type) || file.size > 100 * 1024 * 1024) throw new Error(file.name + ": MP4/WebM/MOV up to 100 MB only.");
                      const data = new FormData(); data.append("file", file); data.append("mediaType", "VIDEO");
                      const response = await fetch("/api/admin/media/upload", { method: "POST", body: data });
                      const result = await response.json();
                      if (!response.ok || !result.url) throw new Error(result.error || "Video upload failed.");
                      urls.push(result.url);
                    }
                    update("videoUrls", [...existing, ...urls].join("\n")); setNotice(urls.length + " video(s) uploaded.");
                  } catch (err) { setError(getErrorMessage(err, "Video upload failed.")); }
                  finally { setUploadingVideos(false); }
                }} />
              </label>
              {uploadingVideos && <p className="mt-2 text-xs text-[#D9BD8D]">Uploading product video securely…</p>}
              <p className="mt-2 text-xs leading-5 text-[#8F887E]">Videos help customers understand fit, fabric movement, texture, product scale and real-life appearance. Keep clips short, vertical-friendly and focused on the product.</p>

              {form.videoUrls.trim() && <div className="mt-3 grid gap-3 sm:grid-cols-2">{form.videoUrls.split(/\r?\n/).map((url) => url.trim()).filter((url) => validWebUrl(url)).map((url, index, list) => <div key={url} className="border border-[#B99A68]/20 bg-[#090909] p-2"><video src={url} controls preload="metadata" className="aspect-video w-full bg-black" /><div className="flex justify-between p-2 text-xs"><span>Video {index + 1}</span><button type="button" className="text-red-300" onClick={() => update("videoUrls", list.filter((item) => item !== url).join("\n"))}>Remove</button></div></div>)}</div>}
              {form.imageUrls.trim() && (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {form.imageUrls.split(/\r?\n/).map((url) => url.trim()).filter((url) => validWebUrl(url)).map((url, index, list) => (
                    <div key={url + index} className="overflow-hidden border border-[#B99A68]/20 bg-[#090909]">
                      <img src={url} alt={`Product preview ${index + 1}`} className="h-32 w-full object-cover" />
                      <div className="flex items-center justify-between p-2 text-xs">
                        <span>Image {index + 1}</span><span className="flex gap-2">
                          <button type="button" disabled={index === 0} onClick={() => { const next = [...list]; [next[index - 1], next[index]] = [next[index]!, next[index - 1]!]; update("imageUrls", next.join("\n")); }}>↑</button>
                          <button type="button" disabled={index === list.length - 1} onClick={() => { const next = [...list]; [next[index + 1], next[index]] = [next[index]!, next[index + 1]!]; update("imageUrls", next.join("\n")); }}>↓</button>
                          <button type="button" className="text-red-300" onClick={() => update("imageUrls", list.filter((_, i) => i !== index).join("\n"))}>Remove</button>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#B99A68]/20 pt-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="font-display text-xl">Variants & inventory</h3>

                <button
                  type="button"
                  className={buttonClass}
                  onClick={() =>
                    update("variants", [...form.variants, emptyVariant()])
                  }
                >
                  + Add variant
                </button>
              </div>

              <p className="mb-4 text-xs leading-5 text-[#8F887E]">
                Each row represents one SKU. Existing variant IDs are retained during editing. Generate a size/colour matrix to create combinations quickly, then review every SKU and stock quantity.
              </p>

              <div className="mb-4 grid gap-3 border border-[#B99A68]/20 bg-[#090909] p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <label className={labelClass}>Sizes (comma separated)
                  <input className={inputClass} value={variantSizeOptions} onChange={(event) => setVariantSizeOptions(event.target.value)} placeholder="S, M, L, XL (optional)" />
                </label>
                <label className={labelClass}>Colours (comma separated)
                  <input className={inputClass} value={variantColorOptions} onChange={(event) => setVariantColorOptions(event.target.value)} placeholder="Black, Ivory, Champagne" />
                </label>
                <button type="button" className={buttonClass} onClick={generateVariantMatrix} disabled={form.variants.length >= 100}>Generate matrix</button>
              </div>

              <div className="space-y-4">
                {form.variants.map((variant, index) => (
                  <div
                    key={variant.id || `new-variant-${index}`}
                    className="border border-[#B99A68]/20 bg-[#090909] p-4"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <span className="text-xs uppercase tracking-widest text-[#D9BD8D]">
                        Variant {index + 1}
                        {variant.id ? " · Existing" : " · New"}
                      </span>

                      <label className="flex items-center gap-2 text-xs text-[#D9BD8D]"><input type="checkbox" checked={variant.isActive} onChange={(event) => setForm((previous) => ({ ...previous, variants: previous.variants.map((item, i) => i === index ? { ...item, isActive: event.target.checked } : item) }))} /> Variant active</label>
                      {variant.id && <div className="flex flex-wrap gap-3 text-xs"><button type="button" className="text-[#D9BD8D] underline" onClick={() => void adjustStock(variant)}>Adjust stock</button><button type="button" className="text-[#D9BD8D] underline" onClick={() => void showStockHistory(variant)}>Stock history</button></div>}
                      {form.variants.length > 1 && (
                        <button
                          type="button"
                          className="text-xs text-red-300 underline"
                          onClick={() =>
                            update(
                              "variants",
                              form.variants.filter(
                                (_, currentIndex) => currentIndex !== index,
                              ),
                            )
                          }
                        >
                          Remove from active variants
                        </button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      {([
                        ["sku", "SKU"],
                        ["size", "Size"],
                        ["colorName", "Colour name"],
                        ["colorHex", "Colour hex e.g. #000000"],
                        ["price", "Variant price override"],
                        ["compareAtPrice", "Variant compare-at"],
                        ["stock", "Available stock"],
                        ["lowStockThreshold", "Low-stock alert threshold"],
                      ] as const).map(([key, label]) => (
                        <label key={key} className={labelClass}>
                          {label}
                          <input
                            className={inputClass}
                            type={
                              ["stock", "lowStockThreshold", "price", "compareAtPrice"].includes(key)
                                ? "number"
                                : "text"
                            }
                            min={
                              ["stock", "lowStockThreshold"].includes(key)
                                ? "0"
                                : key === "price"
                                  ? "0.01"
                                  : key === "compareAtPrice"
                                    ? "0"
                                    : undefined
                            }
                            step={
                              ["price", "compareAtPrice"].includes(key)
                                ? "0.01"
                                : "1"
                            }
                            value={variant[key]}
                            onChange={(event) =>
                              updateVariant(index, key, event.target.value)
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-[#B99A68]/20 pt-5">
              <h3 className="mb-4 font-display text-xl">
                Store visibility & merchandising
              </h3>

              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["isNewArrival", "New Arrival — enables product animation"],
                  ["isBestSeller", "Best Seller badge"],
                  ["isFeatured", "Featured product"],
                  ["isTrending", "Trending product"],
                ] as const).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-3 border border-[#B99A68]/20 p-3 text-sm text-[#E7DDCE]"
                  >
                    <input
                      type="checkbox"
                      checked={form[key]}
                      onChange={(event) => update(key, event.target.checked)}
                    />
                    {label}
                  </label>
                ))}
              </div>

              <p className="mt-3 text-xs leading-5 text-[#8F887E]">
                Only products marked New Arrival should receive continuous
                product animation. Best Seller, Featured and Trending are
                visual labels and do not enable animation.
              </p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Custom badge
                  <input
                    maxLength={50}
                    className={inputClass}
                    value={form.badge}
                    onChange={(event) => update("badge", event.target.value)}
                    placeholder="Limited edition"
                  />
                </label>

                <label className={labelClass}>
                  Product status
                  <select
                    className={inputClass}
                    value={form.status}
                    onChange={(event) => update("status", event.target.value)}
                  >
                    <option value="DRAFT">Draft</option>
                    <option value="ACTIVE">Active</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </label>
              </div>

              <p className="mt-3 text-xs text-[#8F887E]">
                Draft and archived products should not appear in the public
                storefront.
              </p>
            </div>

            <div className="border-t border-[#B99A68]/20 pt-5">
              <h3 className="mb-4 font-display text-xl">SEO details</h3>
              <p className="mb-4 text-xs leading-5 text-[#8F887E]">A unique page title and useful search description help search engines understand this product and can improve how the listing appears in search results. If left blank, the storefront can fall back to the product title and description.</p>

              <label className={labelClass}>
                Meta title
                <input
                  maxLength={180}
                  className={inputClass}
                  value={form.metaTitle}
                  onChange={(event) => update("metaTitle", event.target.value)}
                />
              </label>

              <label className={`${labelClass} mt-4`}>
                Meta description
                <textarea
                  rows={2}
                  maxLength={500}
                  className={inputClass}
                  value={form.metaDescription}
                  onChange={(event) =>
                    update("metaDescription", event.target.value)
                  }
                />
              </label>
            </div>

            <button
              disabled={saving || loading || uploadingImages || uploadingVideos}
              type="submit"
              className="w-full bg-[#B99A68] px-6 py-4 text-xs font-semibold uppercase tracking-[0.2em] text-[#090909] transition hover:bg-[#D9BD8D] disabled:opacity-50"
            >
              {uploadingImages || uploadingVideos
                ? "Finish media uploads first..."
                : saving
                ? "Saving product..."
                : editingId
                  ? "Update product"
                  : "Create product"}
            </button>
          </form>
        </section>

        )}
        <section className={`order-1 border border-[#B99A68]/25 bg-[#111111] p-5 sm:p-7 ${isFormOpen ? "xl:order-2" : "xl:order-1"}`}>
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">
                Product catalogue
              </p>
              <h2 className="mt-2 font-display text-2xl">
                Manage products
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={exportCatalogueCsv} disabled={loading || filteredProducts.length === 0} className={buttonClass}>Export CSV</button>
              <button type="button" onClick={() => void loadProducts()} disabled={loading} className={buttonClass}>Refresh</button>
            </div>
          </div>

          <input
            className={inputClass}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search title, slug or SKU..."
          />

          <div className="grid grid-cols-2 gap-2">
            <select className={inputClass} value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="ALL">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
            <select className={inputClass} value={supplierFilter} onChange={(event) => setSupplierFilter(event.target.value)}><option value="ALL">All suppliers</option>{sellers.map((seller) => <option key={seller.id} value={seller.id}>{seller.businessName || seller.name}</option>)}</select>
          </div>
          <select className={inputClass} value={stockFilter} onChange={(event) => setStockFilter(event.target.value)}><option value="ALL">All stock levels</option><option value="IN">In stock</option><option value="LOW">Low stock</option><option value="OUT">Out of stock</option></select>
          <select
            className={inputClass}
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border border-[#B99A68]/20 bg-[#090909] p-3">
            <label className="flex items-center gap-2 text-xs text-[#D9BD8D]"><input type="checkbox" checked={filteredProducts.length > 0 && filteredProducts.every((product) => selectedProductIds.includes(product.id))} onChange={(event) => setSelectedProductIds(event.target.checked ? Array.from(new Set([...selectedProductIds, ...filteredProducts.map((product) => product.id)])).slice(0, 100) : selectedProductIds.filter((id) => !filteredProducts.some((product) => product.id === id)))} /> Select filtered ({filteredProducts.length})</label>
            <span className="text-[10px] text-[#8F887E]">{selectedProductIds.length} selected · max 100 per action</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!selectedProductIds.length || bulkBusy} onClick={() => void runBulkAction("PUBLISH")} className={buttonClass}>Publish</button>
              <button type="button" disabled={!selectedProductIds.length || bulkBusy} onClick={() => void runBulkAction("DRAFT")} className={buttonClass}>Move to draft</button>
              <button type="button" disabled={!selectedProductIds.length || bulkBusy} onClick={() => void runBulkAction("ARCHIVE")} className={buttonClass}>Archive</button>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {loading && (
              <p className="py-8 text-center text-sm text-[#A7A198]">
                Loading products...
              </p>
            )}

            {!loading &&
              filteredProducts.map((product) => {
                const activeVariants = product.variants.filter(
                  (variant) => variant.isActive,
                );

                const stock = activeVariants.reduce(
                  (total, variant) => total + variant.stock,
                  0,
                );

                const lowStockCount = activeVariants.filter(
                  (variant) => variant.stock <= variant.lowStockThreshold,
                ).length;

                return (
                  <article
                    key={product.id}
                    className="border border-[#B99A68]/20 bg-[#090909] p-4"
                  >
                    <div className="flex gap-3">
                      <input aria-label={`Select ${product.title}`} type="checkbox" checked={selectedProductIds.includes(product.id)} onChange={(event) => setSelectedProductIds((current) => event.target.checked ? (current.length < 100 ? [...current, product.id] : current) : current.filter((id) => id !== product.id))} className="mt-1 h-4 w-4 shrink-0 accent-[#B99A68]" />
                      {product.media.find((item) => item.type === "IMAGE")?.url && (
                        <img
                          src={product.media.find((item) => item.type === "IMAGE")!.url}
                          alt={product.media.find((item) => item.type === "IMAGE")?.alt || product.title}
                          className="h-24 w-20 shrink-0 border border-[#B99A68]/20 object-cover"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <h3 className="font-medium text-[#F5F0E7]">
                          {product.title}
                        </h3>

                        <p className="mt-1 text-xs text-[#A7A198]">
                          {product.category?.name || "Uncategorised"} ·{" "}
                          {product.brand?.name || "No brand"}
                        </p>

                        <p className="mt-1 text-sm text-[#D9BD8D]">
                          {money(product.price)}
                        </p>

                        <p className="mt-1 text-[10px] uppercase tracking-wider text-[#8F887E]">
                          {product.status} · {activeVariants.length} active variants · {product.media.filter((item) => item.type === "IMAGE").length} photos · {product.media.filter((item) => item.type === "VIDEO").length} videos
                        </p>

                        <p className="mt-1 text-xs text-[#A7A198]">
                          Stock: {stock}
                          {lowStockCount > 0 ? ` · ${lowStockCount} low-stock` : ""}
                        </p>

                        <p className="mt-1 text-[10px] text-[#8F887E]">Listing health: {[
                          Boolean(product.title.trim()), Boolean(product.description.trim()), Boolean(product.media.some((item) => item.type === "IMAGE")), product.variants.some((variant) => variant.isActive), Boolean(product.sellerId && product.pickupAddressId), Boolean(product.metaTitle && product.metaDescription),
                        ].filter(Boolean).length}/6 essentials complete</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {product.isNewArrival && (
                            <span className="bg-[#B99A68]/20 px-2 py-1 text-[9px] text-[#D9BD8D]">
                              NEW ARRIVAL
                            </span>
                          )}

                          {product.isBestSeller && (
                            <span className="bg-[#B99A68]/20 px-2 py-1 text-[9px] text-[#D9BD8D]">
                              BEST SELLER
                            </span>
                          )}

                          {product.isFeatured && (
                            <span className="bg-[#B99A68]/20 px-2 py-1 text-[9px] text-[#D9BD8D]">
                              FEATURED
                            </span>
                          )}

                          {product.isTrending && (
                            <span className="bg-[#B99A68]/20 px-2 py-1 text-[9px] text-[#D9BD8D]">
                              TRENDING
                            </span>
                          )}

                          {product.badge && (
                            <span className="bg-white/10 px-2 py-1 text-[9px] text-[#E7DDCE]">
                              {product.badge}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => editProduct(product)} className={`${buttonClass} w-full`}>Edit product</button>
                      <button type="button" disabled={bulkBusy} onClick={() => void setProductVisibility(product)} className={`w-full border px-3 py-2 text-xs font-semibold uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-50 ${product.status === "ACTIVE" ? "border-amber-500/40 text-amber-200 hover:border-amber-300" : "border-emerald-600/40 text-emerald-300 hover:border-emerald-400"}`}>
                        {product.status === "ACTIVE" ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </article>
                );
              })}

            {!loading && filteredProducts.length === 0 && (
              <p className="py-8 text-center text-sm text-[#A7A198]">
                No matching products found.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}


