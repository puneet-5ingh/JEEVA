"use client";

import RichContentEditor, { fromDrafts, toDrafts, type DraftBlock } from "@/components/admin/RichContentEditor";
import ProductLivePreview, { OPEN_LIVE_PREVIEW_EVENT } from "@/components/admin/ProductLivePreview";
import { specsFromText, type ProductPreviewData } from "@/lib/product-preview";
import { isLocalMediaPath } from "@/lib/media-paths";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";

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
  /** Seller portal only: the seller's automatic offers on this product. */
  offers?: ProductOffer[];
  /** Premium content blocks (before/after, features, highlights, photos, story). */
  richContent?: unknown;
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

type ProductOffer = {
  id: string;
  title: string;
  code: string | null;
  type: "PERCENT_OFF" | "FLAT_OFF" | "FREE_SHIPPING";
  value: string | number;
  minOrderAmount: string | number | null;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  rejectionReason: string | null;
};

type OfferType = "" | "PERCENT_OFF" | "FLAT_OFF" | "FREE_SHIPPING";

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
  // Seller portal only: optional offer (% off, ₹ off or free delivery), sent for approval.
  offerType: OfferType;
  offerCode: string;
  offerValue: string;
  offerMinOrder: string;
  offerStartsAt: string;
  offerEndsAt: string;
  richContent: DraftBlock[];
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
  offerType: "",
  offerCode: "",
  offerValue: "",
  offerMinOrder: "",
  offerStartsAt: "",
  offerEndsAt: "",
  richContent: [],
  variants: [emptyVariant()],
});

const inputClass =
  "mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";

const labelClass =
  "block text-[10px] uppercase tracking-[0.18em] text-[#B99A68]";

const buttonClass =
  "border border-[#B99A68]/40 px-4 py-2 text-xs uppercase tracking-wider text-[#D9BD8D] transition hover:border-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-50";

const DRAFT_STORAGE_KEY = "jeeva-product-draft-v1";

type DraftInfo = { savedAt: string; form: FormState };

function parseDraft(raw: string | null): DraftInfo | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DraftInfo>;
    if (!parsed.form || typeof parsed.form.title !== "string" || !Array.isArray(parsed.form.variants)) return null;
    return { savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : "", form: parsed.form };
  } catch {
    return null;
  }
}

function formatSavedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "an earlier session" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function lineCount(value: string) {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).length;
}

function getReadiness(form: FormState) {
  const specCount = form.specsText.split(/\r?\n/).filter((line) => line.includes(":")).length;
  const tagCount = form.tags.split(",").map((tag) => tag.trim()).filter(Boolean).length;
  const metaTitleLength = form.metaTitle.trim().length;
  const metaDescriptionLength = form.metaDescription.trim().length;
  const stockedVariants = form.variants.filter((variant) => variant.isActive && Number(variant.stock) > 0);
  const items = [
    { label: "Title of 20 or more characters", done: form.title.trim().length >= 20, weight: 10 },
    { label: "Description of 150 or more characters", done: form.description.trim().length >= 150, weight: 15 },
    { label: "At least 3 product photos", done: lineCount(form.imageUrls) >= 3, weight: 15 },
    { label: "At least one product video", done: lineCount(form.videoUrls) >= 1, weight: 5 },
    { label: "At least 3 specifications", done: specCount >= 3, weight: 10 },
    { label: "Brand selected", done: form.brandId !== "", weight: 5 },
    { label: "At least 2 tags", done: tagCount >= 2, weight: 5 },
    { label: "HSN code added", done: form.hsnCode.trim() !== "", weight: 5 },
    { label: "Meta title (1 to 60 characters)", done: metaTitleLength >= 1 && metaTitleLength <= 60, weight: 10 },
    { label: "Meta description (120 to 160 characters)", done: metaDescriptionLength >= 120 && metaDescriptionLength <= 160, weight: 10 },
    { label: "Active variant with stock", done: stockedVariants.length > 0, weight: 15 },
  ];
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  const earnedWeight = items.filter((item) => item.done).reduce((sum, item) => sum + item.weight, 0);
  return {
    score: Math.round((earnedWeight / totalWeight) * 100),
    missing: items.filter((item) => !item.done).map((item) => item.label),
  };
}

function getProfitPreview(form: FormState) {
  const price = Number(form.price);
  const cost = Number(form.sellerCostPrice);
  const commissionInput = form.commissionValue.trim();
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(cost) || cost <= 0 || commissionInput === "") return null;
  const commissionRate = Number(commissionInput);
  if (!Number.isFinite(commissionRate) || commissionRate < 0) return null;
  const commission = form.commissionType === "PERCENTAGE" ? (price * commissionRate) / 100 : commissionRate;
  const net = price - cost - commission;
  return { commission, net, marginPercent: (net / price) * 100 };
}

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
  // Dev-only local photo path from the seller upload fallback; the server still checks it.
  if (value.startsWith("/uploads/seller-products/")) return true;
  // Photos uploaded to JEEVA's own server are saved as /media/... paths; the server checks ownership.
  if (isLocalMediaPath(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** For sellers, optional parts of the form stay folded so the main steps are easy to follow. */
function OptionalSection({ fold, title, note, children }: { fold: boolean; title: string; note: string; children: ReactNode }) {
  if (!fold) return <>{children}</>;
  return (
    <details className="group border border-[#B99A68]/20 bg-[#0D0C0A] open:bg-transparent">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Optional</span>
          <span className="mt-1 block text-sm text-[#F5F0E7]">{title}</span>
          <span className="mt-0.5 block text-[11px] text-[#8F887E]">{note}</span>
        </span>
        <span aria-hidden="true" className="text-lg text-[#D9BD8D] transition group-open:rotate-45">+</span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}

function SectionHeading({ eyebrow, title, className = "mb-4" }: { eyebrow: string; title: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">{eyebrow}</p>
      <h3 className="mt-1.5 font-display text-2xl text-[#F5F0E7]">{title}</h3>
    </div>
  );
}

type ProductRow = Product;

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "border-ok/40 text-ok",
  DRAFT: "border-warn/40 text-warn",
  ARCHIVED: "border-[#B99A68]/25 text-[#A7A198]",
};
const STOCK_STYLE: Record<"IN" | "LOW" | "OUT", string> = { IN: "text-ok", LOW: "text-warn", OUT: "text-alert" };
const STOCK_LABEL: Record<"IN" | "LOW" | "OUT", string> = { IN: "In stock", LOW: "Low stock", OUT: "Out of stock" };

function productSummary(product: ProductRow) {
  const activeVariants = product.variants.filter((variant) => variant.isActive);
  const stock = activeVariants.reduce((total, variant) => total + variant.stock, 0);
  const lowStockCount = activeVariants.filter((variant) => variant.stock <= variant.lowStockThreshold).length;
  const image = product.media.find((item) => item.type === "IMAGE");
  const health = [
    Boolean(product.title.trim()),
    Boolean(product.description.trim()),
    Boolean(image),
    activeVariants.length > 0,
    Boolean(product.sellerId && product.pickupAddressId),
    Boolean(product.metaTitle && product.metaDescription),
  ].filter(Boolean).length;
  const stockState: "IN" | "LOW" | "OUT" = stock <= 0 ? "OUT" : lowStockCount > 0 ? "LOW" : "IN";
  const flags = [
    product.isNewArrival ? "New arrival" : null,
    product.isBestSeller ? "Best seller" : null,
    product.isFeatured ? "Featured" : null,
    product.isTrending ? "Trending" : null,
    product.badge || null,
  ]
    .filter((flag): flag is string => Boolean(flag))
    // A custom badge can repeat a flag ("Trending"); show each label once.
    .filter((flag, index, all) => all.findIndex((other) => other.toLowerCase() === flag.toLowerCase()) === index);
  return { activeVariants, stock, lowStockCount, image, health, stockState, flags };
}

// sellerMode is wired in step by step. The default (false) keeps the owner admin exactly as it is.
export default function ProductManager({ sellerMode = false }: { sellerMode?: boolean }) {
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
  const [draftInfo, setDraftInfo] = useState<DraftInfo | null>(null);
  const [baselineSnapshot, setBaselineSnapshot] = useState("");
  const [bulkVariantPrice, setBulkVariantPrice] = useState("");
  const [bulkVariantThreshold, setBulkVariantThreshold] = useState("");
  const isDirty = isFormOpen && JSON.stringify(form) !== baselineSnapshot;
  // Live preview: the product page as the form describes it right now (see ProductLivePreview).
  const previewData = useMemo<ProductPreviewData>(() => ({
    title: form.title,
    description: form.description,
    brandName: brands.find((brand) => brand.id === form.brandId)?.name ?? null,
    price: form.price,
    compareAtPrice: form.compareAtPrice,
    badge: form.badge,
    isNewArrival: form.isNewArrival,
    isBestSeller: form.isBestSeller,
    isFeatured: form.isFeatured,
    images: form.imageUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean),
    videos: form.videoUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean),
    specs: specsFromText(form.specsText),
    variants: form.variants.filter((variant) => variant.isActive).map((variant) => ({
      size: variant.size.trim(),
      colorName: variant.colorName.trim(),
      colorHex: variant.colorHex.trim(),
      price: variant.price,
      compareAtPrice: variant.compareAtPrice,
      stock: Number(variant.stock) || 0,
    })),
    richContent: fromDrafts(form.richContent ?? []),
    sellerMode,
  }), [form, brands, sellerMode]);

  async function loadProducts(showLoader = true) {
    if (showLoader) setLoading(true);

    try {
      const [productsResponse, sellersResponse] = await Promise.all([
        fetch(sellerMode ? "/api/seller/products" : "/api/admin/products", { cache: "no-store" }),
        sellerMode ? Promise.resolve(new Response(JSON.stringify({ sellers: [] }), { status: 200 })) : fetch("/api/admin/sellers", { cache: "no-store" }),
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
      const emptyForm = createEmptyForm();
      setForm(emptyForm);
      setBaselineSnapshot(JSON.stringify(emptyForm));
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

  useEffect(() => {
    try {
      setDraftInfo(parseDraft(window.localStorage.getItem(DRAFT_STORAGE_KEY)));
    } catch {
      setDraftInfo(null);
    }
  }, []);

  useEffect(() => {
    if (!isFormOpen || editingId || !isDirty) return;
    const timer = window.setTimeout(() => {
      if (!form.title.trim() && !form.description.trim() && !form.imageUrls.trim()) return;
      try {
        const savedAt = new Date().toISOString();
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ savedAt, form }));
        setDraftInfo({ savedAt, form });
      } catch {
        // Storage may be full or blocked. Autosave is a convenience, so saving continues without it.
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [form, isFormOpen, editingId, isDirty]);

  useEffect(() => {
    if (!isFormOpen) return;
    function handleSaveShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        const formElement = document.getElementById("product-form");
        if (formElement instanceof HTMLFormElement && !saving) formElement.requestSubmit();
      }
    }
    window.addEventListener("keydown", handleSaveShortcut);
    return () => window.removeEventListener("keydown", handleSaveShortcut);
  }, [isFormOpen, saving]);

  useEffect(() => {
    if (!isDirty) return;
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [isDirty]);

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

    const loadedForm: FormState = {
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
      offerType: "",
      offerCode: "",
      offerValue: "",
      offerMinOrder: "",
      offerStartsAt: "",
      offerEndsAt: "",
      richContent: toDrafts(product.richContent),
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
    };
    setForm(loadedForm);
    setBaselineSnapshot(JSON.stringify(loadedForm));

    setError("");
    setNotice("");
    window.requestAnimationFrame(() => {
      document.getElementById("product-form-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function adjustProductStock(product: Product) {
    editProduct(product);
    window.setTimeout(() => {
      document.getElementById("variants-inventory")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 200);
  }

  function duplicateProduct(product: Product) {
    editProduct(product);
    setEditingId(null);
    setSlugManuallyEdited(true);
    setForm((previous) => ({
      ...previous,
      title: "Copy of " + product.title,
      slug: product.slug + "-copy",
      status: "DRAFT",
      isFeatured: false,
      isTrending: false,
      isBestSeller: false,
      variants: previous.variants.map((variant) => ({
        ...variant,
        id: undefined,
        sku: variant.sku.trim() ? variant.sku.trim() + "-COPY" : "",
        stock: "0",
      })),
    }));
    setBaselineSnapshot("");
    setNotice("Copy created as a draft. Stock is set to 0 and SKUs get a -COPY suffix. Review everything before saving.");
  }

  function restoreDraft() {
    if (!draftInfo) return;
    setEditingId(null);
    setSlugManuallyEdited(draftInfo.form.slug !== "" && draftInfo.form.slug !== slugify(draftInfo.form.title));
    // Older drafts were saved before offer fields existed; fill any missing field with its default.
    setForm({ ...createEmptyForm(), ...draftInfo.form });
    setBaselineSnapshot("");
    setIsFormOpen(true);
    setError("");
    setNotice("Draft restored. Review it before saving.");
    window.requestAnimationFrame(() => {
      document.getElementById("product-form-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function discardDraft() {
    if (!window.confirm("Discard the saved draft? This cannot be undone.")) return;
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Storage is unavailable, so there is nothing to remove.
    }
    setDraftInfo(null);
  }

  function applyToAllVariants() {
    const price = bulkVariantPrice.trim();
    const threshold = bulkVariantThreshold.trim();
    if (!price && !threshold) { setError("Enter a price or low-stock threshold to apply."); return; }
    if (price && (!Number.isFinite(Number(price)) || Number(price) <= 0)) { setError("Enter a valid price greater than zero."); return; }
    if (threshold && (!Number.isInteger(Number(threshold)) || Number(threshold) < 0)) { setError("Low-stock threshold must be a whole number, zero or more."); return; }
    setForm((previous) => ({
      ...previous,
      variants: previous.variants.map((variant) => ({
        ...variant,
        price: price || variant.price,
        lowStockThreshold: threshold || variant.lowStockThreshold,
      })),
    }));
    setError("");
    setNotice("Applied to all variants. Review prices and thresholds before saving.");
  }

  function resetForm(clearMessages = true) {
    setEditingId(null);
    setSlugManuallyEdited(false);
    setIsFormOpen(false);
    setForm(createEmptyForm());
    setBaselineSnapshot("");

    if (clearMessages) {
      setError("");
      setNotice("");
    }
  }

  function offerProblem(): string | null {
    if (!sellerMode || !form.offerType) return null;
    const value = Number(form.offerValue);
    const price = Number(form.price);
    if (form.offerType === "PERCENT_OFF" && (!Number.isFinite(value) || value < 1 || value > 90)) return "Offer: percent off must be between 1 and 90.";
    if (form.offerType === "FLAT_OFF" && (!Number.isFinite(value) || value < 1)) return "Offer: ₹ off must be at least ₹1.";
    if (form.offerType === "FLAT_OFF" && price > 0 && value >= price) return "Offer: ₹ off must be less than the selling price.";
    const cost = Number(form.sellerCostPrice);
    const discount = form.offerType === "PERCENT_OFF" ? (price * value) / 100 : form.offerType === "FLAT_OFF" ? value : 0;
    if (cost > 0 && discount > cost) return "Offer: the discount cannot be more than your cost price, because you fund the offer.";
    if (form.offerMinOrder && (!Number.isFinite(Number(form.offerMinOrder)) || Number(form.offerMinOrder) < 0)) return "Offer: minimum order must be 0 or more.";
    if (form.offerCode.trim() && !/^[A-Za-z0-9]{3,20}$/.test(form.offerCode.trim())) return "Offer: coupon code must be 3 to 20 letters or numbers.";
    if (form.offerEndsAt && new Date(form.offerEndsAt).getTime() <= Date.now()) return "Offer: end date must be in the future.";
    if (form.offerStartsAt && form.offerEndsAt && new Date(form.offerEndsAt) <= new Date(form.offerStartsAt)) return "Offer: end date must be after the start date.";
    return null;
  }

  function offerPayload() {
    if (!sellerMode || !form.offerType) return undefined;
    return {
      type: form.offerType,
      code: form.offerCode.trim().toUpperCase() || null,
      value: form.offerType === "FREE_SHIPPING" ? 0 : Number(form.offerValue),
      minOrderAmount: form.offerMinOrder ? Number(form.offerMinOrder) : null,
      startsAt: form.offerStartsAt ? new Date(form.offerStartsAt).toISOString() : "",
      endsAt: form.offerEndsAt ? new Date(form.offerEndsAt).toISOString() : "",
    };
  }

  const [offerBusy, setOfferBusy] = useState(false);
  async function saveOfferOnly() {
    if (!editingId) return;
    const problem = offerProblem() ?? (form.offerType ? null : "Choose an offer type first.");
    if (problem) { setError(problem); return; }
    setOfferBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/seller/products/${editingId}/offer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(offerPayload()) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Offer could not be saved.");
      setNotice(result.message || "Offer sent for approval.");
      setForm((previous) => ({ ...previous, offerType: "", offerCode: "", offerValue: "", offerMinOrder: "", offerStartsAt: "", offerEndsAt: "" }));
      await loadProducts(false);
    } catch (err) {
      setError(getErrorMessage(err, "Offer could not be saved."));
    } finally {
      setOfferBusy(false);
    }
  }

  async function endOffer(offerId: string) {
    if (!window.confirm("End this offer? The product goes back to its normal price at checkout.")) return;
    setOfferBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/seller/promotions/${offerId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "end" }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Offer could not be ended.");
      setNotice("Offer ended.");
      await loadProducts(false);
    } catch (err) {
      setError(getErrorMessage(err, "Offer could not be ended."));
    } finally {
      setOfferBusy(false);
    }
  }

  function validateForm() {
    if (!form.title.trim()) return "Product title is required.";
    const offerIssue = !editingId ? offerProblem() : null;
    if (offerIssue) return offerIssue;
    if (!form.description.trim()) return "Product description is required.";
    if (form.compareAtPrice && Number(form.compareAtPrice) < Number(form.price)) return "Compare-at price must be greater than or equal to selling price.";
    if (!form.categoryId) return "Please select a category.";
    if (!sellerMode && !form.sellerId) return "Please select the supplier for this product.";
    if (!sellerMode && !form.pickupAddressId) return "Please select a pickup address belonging to this supplier.";
    if (!form.sellerCostPrice || !Number.isFinite(Number(form.sellerCostPrice)) || Number(form.sellerCostPrice) <= 0) {
      return "Enter a valid supplier cost price greater than zero.";
    }
    if (!sellerMode && form.commissionValue.trim() !== "") {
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

      // Sellers may leave SKU blank: the server creates one.
      if (!sellerMode && !variant.sku.trim()) {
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
        metaTitle: form.metaTitle.trim() || (sellerMode ? form.title.trim().slice(0, 60) : "") || null,
        metaDescription: form.metaDescription.trim() || (sellerMode ? form.description.trim().replace(/\s+/g, " ").slice(0, 160) : "") || null,
        richContent: fromDrafts(form.richContent ?? []),
        // New seller products may carry an offer; on edit the offer is saved with its own button.
        ...(sellerMode && !editingId && form.offerType ? { offer: offerPayload() } : {}),
      };

      const response = await fetch(
        sellerMode
          ? editingId
            ? `/api/seller/products/${editingId}`
            : "/api/seller/products"
          : editingId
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

      if (!editingId) {
        try {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // Storage is unavailable, so there is no draft to clear.
        }
        setDraftInfo(null);
      }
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

  const readiness = getReadiness(form);
  if (sellerMode && readiness.missing) {
    // Videos are optional for sellers, and the search title/description are filled in automatically.
    readiness.missing = readiness.missing.filter((label) => !label.startsWith("At least one product video") && !label.startsWith("Meta "));
  }
  const profitPreview = getProfitPreview(form);
  const showDraftBanner = Boolean(draftInfo) && !editingId && !isDirty;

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
      {sellerMode && (
        <div className="flex justify-end">
          <button type="button" onClick={() => window.dispatchEvent(new Event("jeeva:open-product-form"))} className="bg-gradient-to-r from-[#B99A68] to-[#E7C990] px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#090909] shadow-[0_10px_30px_-12px_rgba(231,201,144,0.6)] transition hover:brightness-110">+ Add product</button>
        </div>
      )}
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${products.filter((product) => product.status !== "ACTIVE").length ? "border-[#B99A68]/40 bg-[#171512] text-[#F5F0E7]" : "border-ok/40 bg-[#171512] text-ok"}`}>
        <span>{products.filter((product) => product.status !== "ACTIVE").length ? `${products.filter((product) => product.status !== "ACTIVE").length} products not live on the storefront` : "Every product is live on the storefront"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · catalogue</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111111] to-[#111111] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Catalogue brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
          {products.length} products · {products.filter((product) => product.status === "ACTIVE").length} active · {products.filter((product) => product.status !== "ACTIVE").length} not live · {categories.length} categories · {brands.length} brands.
        </p>
      </section>

      <section id="product-overview" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {statCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className={`group border border-[#B99A68]/25 bg-[#111111] p-5 text-left transition focus:outline-none focus:ring-2 focus:ring-[#B99A68] ${sellerMode ? "duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512] hover:shadow-[0_18px_40px_-20px_rgba(231,201,144,0.55)]" : "hover:border-[#D9BD8D]/70 hover:bg-[#171512]"}`}
            title={`Filter catalogue by ${card.label.toLowerCase()}`}
          >
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#A7A198]">{card.label}</p>
            <p className="mt-3 font-display text-3xl text-[#D9BD8D]">{card.value.toLocaleString("en-IN")}</p>
            <p className="mt-2 text-[9px] uppercase tracking-wider text-[#8F887E] group-hover:text-[#D9BD8D]">Click to filter catalogue ↗</p>
          </button>
        ))}
      </section>

      {showDraftBanner && (
        <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-[#B99A68]/40 bg-[#111111] p-4">
          <p className="text-sm text-[#E8D8BD]">
            Unsaved product draft from {draftInfo ? formatSavedAt(draftInfo.savedAt) : ""}
            {draftInfo?.form.title.trim() ? ` — "${draftInfo.form.title.trim()}"` : ""}.
          </p>
          <div className="flex gap-2">
            <button type="button" className={buttonClass} onClick={restoreDraft}>Restore draft</button>
            <button type="button" className={buttonClass} onClick={discardDraft}>Discard</button>
          </div>
        </div>
      )}
      <div className={`grid gap-8 ${isFormOpen ? "xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]" : "grid-cols-1"}`}>
        {isFormOpen && (
        <section id="product-form-panel" className="order-2 scroll-mt-6 border border-[#B99A68]/25 bg-[#111111] p-5 sm:p-7 xl:order-1">
          <ProductLivePreview data={previewData} />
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
              onClick={() => {
                if (isDirty && !window.confirm(editingId ? "Close without saving your changes to this product?" : "Close the form? A new-product draft stays saved on this device.")) return;
                resetForm();
              }}
              className={buttonClass}
            >
              Close form
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mb-4 border border-alert/30 bg-alert-soft p-3 text-sm text-alert"
            >
              {error}
            </p>
          )}

          {notice && (
            <p
              role="status"
              className="mb-4 border border-ok/30 bg-ok-soft p-3 text-sm text-ok"
            >
              {notice}
            </p>
          )}

          {!sellerMode && <div className="mb-5 border border-[#B99A68]/20 bg-[#090909] p-4">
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
          </div>}
          <section className="mb-5 grid gap-4 lg:grid-cols-2">
            <div className="border border-[#B99A68]/20 bg-[#090909] p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-semibold uppercase tracking-[.18em] text-[#D9BD8D]">Listing readiness</h3>
                <span className="font-display text-2xl text-[#D9BD8D]">{readiness.score}%</span>
              </div>
              <div className="mt-3 h-1.5 w-full bg-[#1d1a16]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={readiness.score}>
                <div className="h-1.5 bg-[#B99A68] transition-all" style={{ width: `${readiness.score}%` }} />
              </div>
              {readiness.missing.length > 0 ? (
                <ul className="mt-3 space-y-1 text-xs text-[#A7A198]">
                  {readiness.missing.map((label) => <li key={label}>• {label}</li>)}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-ok">All readiness checks are complete.</p>
              )}
            </div>
{!sellerMode && (<>
            <div className="border border-[#B99A68]/20 bg-[#090909] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-[.18em] text-[#D9BD8D]">Profit preview (admin only)</h3>
              {profitPreview ? (
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-[#A7A198]">
                  <dt>Commission (on selling price)</dt>
                  <dd className="text-right">{money(profitPreview.commission)}</dd>
                  <dt>Profit after supplier cost and commission</dt>
                  <dd className={`text-right ${profitPreview.net < 0 ? "text-alert" : "text-ok"}`}>{money(profitPreview.net)}</dd>
                  <dt>Margin</dt>
                  <dd className="text-right">{profitPreview.marginPercent.toFixed(1)}%</dd>
                </dl>
              ) : (
                <p className="mt-3 text-xs leading-5 text-[#8F887E]">Enter selling price, supplier cost and commission to see the estimated profit.</p>
              )}
              <p className="mt-3 text-[10px] leading-5 text-[#8F887E]">Estimate only. Tax is not deducted. Customers never see this panel.</p>
            </div>
</>)}
          </section>
          <form id="product-form" onSubmit={submit} className="space-y-5">
            <section className="grid gap-4 border border-[#B99A68]/25 bg-[#090909] p-4 lg:grid-cols-[minmax(0,1fr)_240px]">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Live storefront preview</p>
                  <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_LIVE_PREVIEW_EVENT))} className="rounded-full border border-[#D9BD8D]/50 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E8D8BD] transition hover:border-[#D9BD8D] hover:bg-[#D9BD8D]/10">See the full product page ↗</button>
                </div>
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
                {form.imageUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean).slice(0, 4).map((url, index) => (
                  <div key={url + index} className={`relative overflow-hidden border border-[#B99A68]/20 bg-[#111] ${index === 0 ? "col-span-2 row-span-2 aspect-square lg:col-span-2" : "aspect-square"}`}>
                    <img src={url} alt={form.title.trim() || "Product preview"} className="h-full w-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-black/75 p-1">
                      <button type="button" disabled={index === 0} onClick={() => { const urls = form.imageUrls.split(/\r?\n/).map((v) => v.trim()).filter(Boolean); const current = urls[index] ?? ""; const previous = urls[index - 1] ?? ""; urls[index - 1] = current; urls[index] = previous; update("imageUrls", urls.join("\n")); }} className="text-[9px] text-white disabled:opacity-30">←</button>
                      <button type="button" onClick={() => update("imageUrls", form.imageUrls.split(/\r?\n/).map((v) => v.trim()).filter(Boolean).filter((_, i) => i !== index).join("\n"))} className="text-[9px] text-alert">Remove</button>
                      <button type="button" disabled={index === form.imageUrls.split(/\r?\n/).map((v) => v.trim()).filter(Boolean).length - 1} onClick={() => { const urls = form.imageUrls.split(/\r?\n/).map((v) => v.trim()).filter(Boolean); const current = urls[index] ?? ""; const next = urls[index + 1] ?? ""; urls[index] = next; urls[index + 1] = current; update("imageUrls", urls.join("\n")); }} className="text-[9px] text-white disabled:opacity-30">→</button>
                    </div>
                  </div>
                ))}
                {form.imageUrls.split(/\r?\n/).map((v) => v.trim()).filter(Boolean).length === 0 && <div className="col-span-3 flex aspect-square items-center justify-center border border-dashed border-[#B99A68]/30 text-center text-xs text-[#8F887E] lg:col-span-2">Upload product photos to preview the listing.</div>}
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

            <>
<div className="border-t border-[#B99A68]/20 pt-5">
            {!sellerMode && (<>
              <SectionHeading eyebrow="Fulfilment" title="Supplier & fulfilment" />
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
                <p className="mt-3 text-xs text-warn">
                  No active suppliers are available. Create or activate a supplier in Seller Management first.
                  <a href="/admin/sellers" className="ml-2 underline">Open Seller Management</a>
                </p>
              )}

              {form.sellerId && availablePickupAddresses.length === 0 && (
                <p className="mt-3 text-xs text-warn">
                  This supplier has no active pickup address. Add one in Seller Management before saving.
                  <a href="/admin/sellers" className="ml-2 underline">Manage pickup addresses</a>
                </p>
              )}
            </>)}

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

                {!sellerMode && (<>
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
                </>)}
              </div>
              {!sellerMode && (
              <p className="mt-2 text-xs text-[#8F887E]">
                Customer selling price is entered separately below. A blank commission value uses the supplier&apos;s configured default.
              </p>
              )}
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

            {sellerMode && (
              <div className="border border-[#B99A68]/25 bg-[#0F0E0C] p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#D9BD8D]">Offer (optional)</p>
                  <p className="text-[11px] text-[#8F887E]">Applies at checkout after JEEVA approves it: automatically, or only with your coupon code.</p>
                </div>
                {editingId && (() => {
                  const offers = products.find((product) => product.id === editingId)?.offers ?? [];
                  return offers.length ? (
                    <ul className="mt-3 space-y-2">
                      {offers.map((offer) => (
                        <li key={offer.id} className="flex flex-wrap items-center justify-between gap-2 border border-white/10 px-3 py-2 text-xs">
                          <span className="text-[#E7DCCB]">{offer.title}{offer.code ? ` · code ${offer.code}` : " · automatic"}{offer.minOrderAmount ? ` · min ₹${Number(offer.minOrderAmount)}` : ""}{offer.endsAt ? ` · until ${new Date(offer.endsAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}` : ""}</span>
                          <span className="flex items-center gap-2">
                            <span className={offer.status === "ACTIVE" ? "text-ok" : offer.status === "REJECTED" ? "text-alert" : "text-warn"}>
                              {offer.status === "PENDING_APPROVAL" ? "Waiting for approval" : offer.status === "ACTIVE" ? "Live" : offer.status === "PAUSED" ? "Paused" : `Rejected${offer.rejectionReason ? `: ${offer.rejectionReason}` : ""}`}
                            </span>
                            {offer.status !== "REJECTED" && (
                              <button type="button" disabled={offerBusy} onClick={() => void endOffer(offer.id)} className="border border-black/15 px-2 py-1 text-[10px] uppercase tracking-wider text-[#A7A198] hover:text-alert disabled:opacity-40">End</button>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null;
                })()}
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <label className={labelClass}>
                    Offer type
                    <select className={inputClass} value={form.offerType} onChange={(event) => update("offerType", event.target.value as OfferType)}>
                      <option value="">No offer</option>
                      <option value="PERCENT_OFF">% off</option>
                      <option value="FLAT_OFF">₹ off</option>
                      <option value="FREE_SHIPPING">Free delivery</option>
                    </select>
                  </label>
                  {(form.offerType === "PERCENT_OFF" || form.offerType === "FLAT_OFF") && (
                    <label className={labelClass}>
                      {form.offerType === "PERCENT_OFF" ? "Percent off (1 to 90)" : "Amount off (₹ per unit)"}
                      <input type="number" min="1" max={form.offerType === "PERCENT_OFF" ? "90" : undefined} step="0.01" className={inputClass} value={form.offerValue} onChange={(event) => update("offerValue", event.target.value)} />
                    </label>
                  )}
                  {form.offerType && (
                    <label className={labelClass}>
                      Coupon code (optional)
                      <input maxLength={20} className={`${inputClass} uppercase`} value={form.offerCode} onChange={(event) => update("offerCode", event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="Blank = automatic" />
                    </label>
                  )}
                  {form.offerType && (
                    <label className={labelClass}>
                      Minimum order (₹, optional)
                      <input type="number" min="0" step="0.01" className={inputClass} value={form.offerMinOrder} onChange={(event) => update("offerMinOrder", event.target.value)} placeholder="No minimum" />
                    </label>
                  )}
                  {form.offerType && (
                    <label className={labelClass}>
                      Starts (optional)
                      <input type="datetime-local" className={inputClass} value={form.offerStartsAt} onChange={(event) => update("offerStartsAt", event.target.value)} />
                    </label>
                  )}
                  {form.offerType && (
                    <label className={labelClass}>
                      Ends (optional)
                      <input type="datetime-local" className={inputClass} value={form.offerEndsAt} onChange={(event) => update("offerEndsAt", event.target.value)} />
                    </label>
                  )}
                </div>
                {form.offerType && (() => {
                  const price = Number(form.price);
                  const value = Number(form.offerValue);
                  const offerPrice = form.offerType === "PERCENT_OFF" ? Math.round(price * (1 - value / 100)) : form.offerType === "FLAT_OFF" ? Math.round(price - value) : price;
                  const funded = form.offerType === "FREE_SHIPPING" ? null : Math.max(0, price - offerPrice);
                  return (
                    <p className="mt-3 text-[11px] leading-5 text-[#A7A198]">
                      {form.offerType === "FREE_SHIPPING"
                        ? "Buyers get free delivery when every item in their bag has a free-delivery offer. The delivery charge waived is deducted from your payout."
                        : price > 0 && value > 0
                          ? `Buyers pay about ₹${Math.max(1, offerPrice).toLocaleString("en-IN")} instead of ₹${price.toLocaleString("en-IN")}. About ₹${(funded ?? 0).toLocaleString("en-IN")} per unit is deducted from your payout.`
                          : "Enter the selling price and the offer value to see the offer price."}
                      {form.offerCode.trim() ? ` Buyers must enter ${form.offerCode.trim().toUpperCase()} at checkout; share the code with them yourself.` : " Applies automatically; no code needed."}
                      {" "}If a JEEVA deal on this product gives a lower price, the deal applies instead and nothing is deducted.
                    </p>
                  );
                })()}
                {editingId && (
                  <div className="mt-3">
                    <button type="button" disabled={offerBusy || !form.offerType} onClick={() => void saveOfferOnly()} className="border border-[#B99A68]/50 px-4 py-2 text-[10px] uppercase tracking-[0.16em] text-[#E7C990] disabled:opacity-40">{offerBusy ? "Saving…" : "Send offer for approval"}</button>
                    <span className="ml-3 text-[10px] text-[#8F887E]">Saves only the offer; works for live products too.</span>
                  </div>
                )}
              </div>
            )}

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

              {!sellerMode && (
              <label className={labelClass}>
                HSN code
                <input
                  className={inputClass}
                  value={form.hsnCode}
                  onChange={(event) => update("hsnCode", event.target.value)}
                />
              </label>
              )}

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

            </>

            <div className="border-t border-[#B99A68]/20 pt-5">
              <SectionHeading eyebrow="Media" title="Product images" className="mb-3" />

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
                      const response = await fetch(sellerMode ? "/api/seller/media/upload" : "/api/admin/media/upload", { method: "POST", body: data });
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
              {!sellerMode && (<>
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
                      const response = await fetch(sellerMode ? "/api/seller/media/upload" : "/api/admin/media/upload", { method: "POST", body: data });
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

              {form.videoUrls.trim() && <div className="mt-3 grid gap-3 sm:grid-cols-2">{form.videoUrls.split(/\r?\n/).map((url) => url.trim()).filter((url) => validWebUrl(url)).map((url, index, list) => <div key={url} className="border border-[#B99A68]/20 bg-[#090909] p-2"><video src={url} controls preload="metadata" className="aspect-video w-full bg-[#171512]" /><div className="flex justify-between p-2 text-xs"><span>Video {index + 1}</span><button type="button" className="text-alert" onClick={() => update("videoUrls", list.filter((item) => item !== url).join("\n"))}>Remove</button></div></div>)}</div>}
              </>)}
              {form.imageUrls.trim() && (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {form.imageUrls.split(/\r?\n/).map((url) => url.trim()).filter((url) => validWebUrl(url)).map((url, index, list) => (
                    <div key={url + index} className="overflow-hidden border border-[#B99A68]/20 bg-[#090909]">
                      <img src={url} alt={`Product preview ${index + 1}`} className="h-32 w-full object-cover" />
                      <div className="flex items-center justify-between p-2 text-xs">
                        <span>Image {index + 1}</span><span className="flex gap-2">
                          <button type="button" disabled={index === 0} onClick={() => { const next = [...list]; [next[index - 1], next[index]] = [next[index]!, next[index - 1]!]; update("imageUrls", next.join("\n")); }}>↑</button>
                          <button type="button" disabled={index === list.length - 1} onClick={() => { const next = [...list]; [next[index + 1], next[index]] = [next[index]!, next[index + 1]!]; update("imageUrls", next.join("\n")); }}>↓</button>
                          <button type="button" className="text-alert" onClick={() => update("imageUrls", list.filter((_, i) => i !== index).join("\n"))}>Remove</button>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <OptionalSection fold={sellerMode} title="Premium product page" note="Badges, icons, comparison and FAQ below the product. Skip it for now if you like.">
            <div className="border-t border-[#B99A68]/20 pt-5">
              <SectionHeading eyebrow="Premium page" title="Premium product page (badges, icons, comparison, FAQ, videos…)" className="mb-2" />
              <p className="mb-4 text-xs leading-5 text-[#8F887E]">Shown below the product details on the product page, like brand pages on large marketplaces. Optional, but it makes the product look premium.</p>
              <RichContentEditor
                value={form.richContent ?? []}
                onChange={(next) => update("richContent", next)}
                uploadUrl={sellerMode ? "/api/seller/media/upload" : "/api/admin/media/upload"}
                allowUrlInput={!sellerMode}
                allowVideos={!sellerMode}
                disabled={saving}
              />
            </div>
            </OptionalSection>

            <div id="variants-inventory" className="scroll-mt-24 border-t border-[#B99A68]/20 pt-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <SectionHeading eyebrow="Inventory" title="Variants & inventory" className="" />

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

              <div className="mb-4 grid gap-3 border border-[#B99A68]/20 bg-[#090909] p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <label className={labelClass}>Set price override on all variants (INR)
                  <input type="number" min="0.01" step="0.01" className={inputClass} value={bulkVariantPrice} onChange={(event) => setBulkVariantPrice(event.target.value)} placeholder="Blank = keep each variant's price" />
                </label>
                <label className={labelClass}>Set low-stock threshold on all variants
                  <input type="number" min="0" step="1" className={inputClass} value={bulkVariantThreshold} onChange={(event) => setBulkVariantThreshold(event.target.value)} placeholder="Blank = keep each threshold" />
                </label>
                <button type="button" className={buttonClass} onClick={applyToAllVariants}>Apply to all variants</button>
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
                          className="text-xs text-alert underline"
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

            {!sellerMode && (<>
<div className="border-t border-[#B99A68]/20 pt-5">
              <SectionHeading eyebrow="Merchandising" title="Store visibility & merchandising" />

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

            </>)}

            <OptionalSection fold={sellerMode} title="Search (SEO) details" note="Left blank, we fill these from your title and description.">
            <div className="border-t border-[#B99A68]/20 pt-5">
              <SectionHeading eyebrow="Search" title="SEO details" />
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

            <div className="border border-[#B99A68]/20 bg-[#090909] p-4">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Search result preview</p>
              <p className="mt-2 truncate text-sm text-[#8AB4F8]">{form.metaTitle.trim() || form.title.trim() || "Product title"}</p>
              <p className="truncate text-xs text-[#8F887E]">the-jeeva.in › products › {form.slug.trim() || slugify(form.title) || "product-slug"}</p>
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#A7A198]">{form.metaDescription.trim() || form.description.trim() || "Meta description appears here."}</p>
              <p className="mt-3 text-[10px] text-[#8F887E]">Meta title {form.metaTitle.length}/60 · Meta description {form.metaDescription.length}/160 characters. Aim for 120 to 160.</p>
            </div>
            </OptionalSection>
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

          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <select className={inputClass} value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="ALL">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
            {!sellerMode && (<select className={inputClass} value={supplierFilter} onChange={(event) => setSupplierFilter(event.target.value)}><option value="ALL">All suppliers</option>{sellers.map((seller) => <option key={seller.id} value={seller.id}>{seller.businessName || seller.name}</option>)}</select>)}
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
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border border-[#B99A68]/20 bg-[#090909] p-3">
            <label className="flex items-center gap-2 text-xs text-[#D9BD8D]"><input type="checkbox" checked={filteredProducts.length > 0 && filteredProducts.every((product) => selectedProductIds.includes(product.id))} onChange={(event) => setSelectedProductIds(event.target.checked ? Array.from(new Set([...selectedProductIds, ...filteredProducts.map((product) => product.id)])).slice(0, 100) : selectedProductIds.filter((id) => !filteredProducts.some((product) => product.id === id)))} /> Select filtered ({filteredProducts.length})</label>
            <span className="text-[10px] text-[#8F887E]">{selectedProductIds.length} selected · max 100 per action</span>
            <div className="flex flex-wrap gap-2">
              {!sellerMode && (<button type="button" disabled={!selectedProductIds.length || bulkBusy} onClick={() => void runBulkAction("PUBLISH")} className={buttonClass}>Publish</button>)}
              {!sellerMode && (<button type="button" disabled={!selectedProductIds.length || bulkBusy} onClick={() => void runBulkAction("DRAFT")} className={buttonClass}>Move to draft</button>)}
              {!sellerMode && (<button type="button" disabled={!selectedProductIds.length || bulkBusy} onClick={() => void runBulkAction("ARCHIVE")} className={buttonClass}>Archive</button>)}
            </div>
          </div>
          <div className="mt-5">
            {loading && <p className="py-8 text-center text-sm text-[#A7A198]">Loading products...</p>}

            {!loading && filteredProducts.length === 0 && (
              <p className="py-10 text-center text-sm text-[#A7A198]">No matching products found.</p>
            )}

            {!loading && filteredProducts.length > 0 && (
              <>
                <div className="hidden overflow-x-auto border border-[#B99A68]/20 md:block">
                  <table className="w-full min-w-[920px] text-left text-xs">
                    <caption className="sr-only">Product catalogue</caption>
                    <thead className="bg-[#090909] text-[9px] uppercase tracking-[0.16em] text-[#B99A68]">
                      <tr className="border-b border-[#B99A68]/20">
                        <th scope="col" className="w-12 px-3 py-3 font-semibold">Sr. No.</th>
                        <th scope="col" className="w-10 px-3 py-3"><span className="sr-only">Select</span></th>
                        <th scope="col" className="px-3 py-3 font-semibold">Product</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                        <th scope="col" className="px-3 py-3 text-right font-semibold">Price</th>
                        <th scope="col" className="px-3 py-3 text-right font-semibold">Stock</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Listing health</th>
                        <th scope="col" className="px-3 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#B99A68]/15">
                      {filteredProducts.map((product, index) => {
                        const row = productSummary(product);
                        const isActive = product.status === "ACTIVE";
                        return (
                          <tr key={product.id} className="align-middle transition hover:bg-[#15130F]">
                            <td className="px-3 py-3 tabular-nums text-[#A7A198]">{index + 1}</td>
                            <td className="px-3 py-3">
                              <input
                                aria-label={`Select ${product.title}`}
                                type="checkbox"
                                checked={selectedProductIds.includes(product.id)}
                                onChange={(event) => setSelectedProductIds((current) => event.target.checked ? (current.length < 100 ? [...current, product.id] : current) : current.filter((id) => id !== product.id))}
                                className="h-4 w-4 accent-[#B99A68]"
                              />
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-3">
                                {row.image?.url ? (
                                  <img src={row.image.url} alt={row.image.alt || product.title} className="h-14 w-11 shrink-0 border border-[#B99A68]/20 object-cover" />
                                ) : (
                                  <div className="flex h-14 w-11 shrink-0 items-center justify-center border border-dashed border-[#B99A68]/25 text-[8px] uppercase text-[#8F887E]">No image</div>
                                )}
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-[#F5F0E7]">{product.title}</p>
                                  <p className="mt-0.5 truncate text-[11px] text-[#A7A198]">{product.category?.name || "Uncategorised"} · {product.brand?.name || "No brand"}</p>
                                  {row.flags.length > 0 && (
                                    <p className="mt-1 flex flex-wrap gap-1">
                                      {row.flags.map((flag) => <span key={flag} className="bg-[#B99A68]/15 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[#D9BD8D]">{flag}</span>)}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <span className={`border px-2 py-1 text-[9px] uppercase tracking-[0.14em] ${STATUS_STYLE[product.status] ?? "border-[#B99A68]/25 text-[#A7A198]"}`}>{product.status}</span>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-[#D9BD8D]">{money(product.price)}</td>
                            <td className="px-3 py-3 text-right">
                              <p className="tabular-nums text-[#F5F0E7]">{row.stock}</p>
                              <p className={`mt-1 text-[10px] ${STOCK_STYLE[row.stockState]}`}>
                                {STOCK_LABEL[row.stockState]}{row.lowStockCount > 0 ? ` · ${row.lowStockCount} low` : ""}
                              </p>
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-20 bg-white/10"><div className="h-1.5 bg-[#B99A68]" style={{ width: `${(row.health / 6) * 100}%` }} /></div>
                                <span className="tabular-nums text-[#A7A198]">{row.health}/6</span>
                              </div>
                              <p className="mt-1 text-[10px] text-[#8F887E]">{product.media.filter((item) => item.type === "VIDEO").length} videos · {product.media.filter((item) => item.type === "IMAGE").length} photos</p>
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => adjustProductStock(product)} className={buttonClass}>Adjust stock</button>
                                <button type="button" onClick={() => editProduct(product)} className={buttonClass}>Edit</button>
                                <button type="button" onClick={() => duplicateProduct(product)} className={buttonClass}>Duplicate</button>
                                <button
                                  type="button"
                                  disabled={bulkBusy}
                                  onClick={() => void setProductVisibility(product)}
                                  className={`border px-3 py-2 text-[10px] font-semibold uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-50 ${isActive ? "border-warn/40 text-warn hover:border-warn/40" : "border-ok/40 text-ok hover:border-ok/40"}`}
                                >
                                  {isActive ? "Deactivate" : "Activate"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 md:hidden">
                  {filteredProducts.map((product) => {
                    const row = productSummary(product);
                    const isActive = product.status === "ACTIVE";
                    return (
                      <article key={product.id} className="border border-[#B99A68]/20 bg-[#090909] p-4">
                        <div className="flex gap-3">
                          <input aria-label={`Select ${product.title}`} type="checkbox" checked={selectedProductIds.includes(product.id)} onChange={(event) => setSelectedProductIds((current) => event.target.checked ? (current.length < 100 ? [...current, product.id] : current) : current.filter((id) => id !== product.id))} className="mt-1 h-4 w-4 shrink-0 accent-[#B99A68]" />
                          {row.image?.url && <img src={row.image.url} alt={row.image.alt || product.title} className="h-24 w-20 shrink-0 border border-[#B99A68]/20 object-cover" />}
                          <div className="min-w-0 flex-1">
                            <h3 className="font-medium text-[#F5F0E7]">{product.title}</h3>
                            <p className="mt-1 text-xs text-[#A7A198]">{product.category?.name || "Uncategorised"} · {product.brand?.name || "No brand"}</p>
                            <p className="mt-1 text-sm text-[#D9BD8D]">{money(product.price)}</p>
                            <p className="mt-1 text-[10px] uppercase tracking-wider text-[#8F887E]">{product.status} · {row.activeVariants.length} active variants</p>
                            <p className={`mt-1 text-xs ${STOCK_STYLE[row.stockState]}`}>Stock {row.stock} · {STOCK_LABEL[row.stockState]}</p>
                            <p className="mt-1 text-[10px] text-[#8F887E]">Listing health {row.health}/6</p>
                            {row.flags.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {row.flags.map((flag) => <span key={flag} className="bg-[#B99A68]/20 px-2 py-1 text-[9px] uppercase text-[#D9BD8D]">{flag}</span>)}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <button type="button" onClick={() => duplicateProduct(product)} className={`${buttonClass} col-span-2`}>Duplicate as draft</button>
                          <button type="button" onClick={() => adjustProductStock(product)} className={`${buttonClass} w-full`}>Adjust stock</button>
                          <button type="button" onClick={() => editProduct(product)} className={`${buttonClass} w-full`}>Edit</button>
                          <button type="button" disabled={bulkBusy} onClick={() => void setProductVisibility(product)} className={`w-full border px-3 py-2 text-xs font-semibold uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-50 ${isActive ? "border-warn/40 text-warn hover:border-warn/40" : "border-ok/40 text-ok hover:border-ok/40"}`}>
                            {isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}


