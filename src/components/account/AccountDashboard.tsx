"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AddressBook from "@/components/account/AddressBook";

type Customer = { id: string; name: string | null; email: string; phone: string | null };
type Order = {
  id: string;
  orderNumber: string;
  status: string;
  grandTotal: number;
  placedAt: string;
  estimatedDeliveryAt: string | null;
};
type ActiveOrder = Omit<Order, "grandTotal"> | null;
type Address = {
  id: string;
  label: string | null;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
  createdAt?: Date;
};
type Profile = {
  emailVerified: string | null;
  memberSince: string;
  consents: { personalization: boolean; marketing: boolean; cartReminders: boolean };
};
type Props = {
  customer: Customer;
  profile: Profile;
  activeOrder: ActiveOrder;
  orders: Order[];
  addresses: Address[];
  stats: { totalOrders: number; activeOrders: number; deliveredOrders: number; savedAddresses: number };
};

const TRACK_STEPS = [
  { label: "Order placed", statuses: ["ORDER_PLACED", "PENDING_CONFIRMATION", "CONFIRMED"] },
  { label: "Preparing", statuses: ["PROCESSING", "PACKING"] },
  { label: "Shipped", statuses: ["SHIPPED"] },
  { label: "Out for delivery", statuses: ["OUT_FOR_DELIVERY"] },
  { label: "Delivered", statuses: ["DELIVERED"] },
];

const STATUS_TONE: Record<string, string> = {
  DELIVERED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CANCELLED: "bg-red-50 text-red-800 border-red-200",
  RETURNED: "bg-stone-100 text-stone-700 border-stone-300",
  REFUNDED: "bg-stone-100 text-stone-700 border-stone-300",
  RETURN_REQUESTED: "bg-amber-50 text-amber-800 border-amber-200",
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const shortDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
const statusLabel = (value: string) => value.toLowerCase().replaceAll("_", " ");
const PHONE = /^[6-9][0-9]{9}$/;

const input =
  "mt-2 w-full border border-onyx/15 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-onyx/30 focus:border-gold-deep focus:ring-2 focus:ring-gold/20";
const eyebrow = "text-[10px] uppercase tracking-[.22em] text-gold-deep";
const card = "border border-onyx/10 bg-white p-5 sm:p-7";

export default function AccountDashboard({ customer, profile, activeOrder, orders, addresses, stats }: Props) {
  const router = useRouter();
  const [name, setName] = useState(customer.name ?? "");
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [consents, setConsents] = useState(profile.consents);
  const [savedName, setSavedName] = useState(customer.name ?? "");
  const [savedPhone, setSavedPhone] = useState(customer.phone ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"profile" | "privacy" | "logout" | null>(null);

  const firstName = (savedName || customer.name || "").trim().split(/\s+/)[0] || "there";
  const initials = (savedName || customer.email)
    .trim()
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const profileDirty = name.trim() !== savedName.trim() || phone !== savedPhone;
  const profileValid = name.trim().length >= 2 && (phone === "" || PHONE.test(phone));
  const emailVerified = Boolean(profile.emailVerified);

  const completeness = useMemo(() => {
    const checks = [
      { label: "Add your full name", done: savedName.trim().length >= 2, href: "#profile" },
      { label: "Add a 10-digit mobile number", done: PHONE.test(savedPhone), href: "#profile" },
      { label: "Verify your email", done: emailVerified, href: "#profile" },
      { label: "Save a delivery address", done: addresses.length > 0, href: "#addresses" },
    ];
    const done = checks.filter((check) => check.done).length;
    return { percent: Math.round((done / checks.length) * 100), missing: checks.filter((check) => !check.done) };
  }, [savedName, savedPhone, emailVerified, addresses.length]);

  const trackIndex = activeOrder ? TRACK_STEPS.findIndex((step) => step.statuses.includes(activeOrder.status)) : -1;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profileValid || !profileDirty) return;
    setBusy("profile");
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/customer/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), phone }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to save your profile.");
      setSavedName(data.customer?.name ?? name.trim());
      setSavedPhone(data.customer?.phone ?? "");
      setName(data.customer?.name ?? name.trim());
      setPhone(data.customer?.phone ?? "");
      setMessage("Profile saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save your profile.");
    } finally {
      setBusy(null);
    }
  }

  async function saveConsent(key: keyof Profile["consents"], value: boolean) {
    const previous = consents;
    const apiKey = key === "personalization" ? "consentPersonalization" : key === "marketing" ? "consentMarketing" : "consentCartReminders";
    setConsents({ ...consents, [key]: value });
    setBusy("privacy");
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/customer/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [apiKey]: value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to update your preference.");
      setMessage("Privacy preference saved.");
    } catch (err) {
      setConsents(previous);
      setError(err instanceof Error ? err.message : "Unable to update your preference.");
    } finally {
      setBusy(null);
    }
  }

  async function logout() {
    setBusy("logout");
    setError("");
    try {
      const response = await fetch("/api/customer/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Unable to sign out. Please try again.");
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign out.");
      setBusy(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f5f0] text-onyx">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-7 sm:py-12">
        <header className="relative overflow-hidden bg-onyx px-6 py-8 text-ivory sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full border border-gold/20" />
          <div className="pointer-events-none absolute -right-2 -top-8 h-48 w-48 rounded-full border border-gold/15" />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-gold/60 font-serif text-xl text-gold" aria-hidden="true">
                {initials || "J"}
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-[.3em] text-gold">JEEVA private account</p>
                <h1 className="mt-2 font-serif text-3xl sm:text-4xl">Welcome back, {firstName}.</h1>
                <p className="mt-2 text-xs text-ivory/60">
                  Member since {shortDate(profile.memberSince)} · {customer.email}
                  {emailVerified ? " · Email verified" : " · Email not verified"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              disabled={busy === "logout"}
              className="border border-ivory/30 px-5 py-3 text-[9px] uppercase tracking-[.2em] transition hover:border-gold hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:opacity-50"
            >
              {busy === "logout" ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </header>

        <nav aria-label="Account sections" className="sticky top-0 z-10 mt-4 flex gap-1 overflow-x-auto border border-onyx/10 bg-white/95 p-1 text-[10px] uppercase tracking-[.16em] backdrop-blur">
          {[
            { href: "#overview", label: "Overview" },
            { href: "#orders", label: "Orders" },
            { href: "#profile", label: "Profile" },
            { href: "#addresses", label: "Addresses" },
            { href: "#privacy", label: "Privacy" },
          ].map((item) => (
            <a key={item.href} href={item.href} className="whitespace-nowrap px-4 py-2.5 text-onyx/70 transition hover:bg-stone-100 hover:text-onyx focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
              {item.label}
            </a>
          ))}
        </nav>

        {(error || message) && (
          <div className="mt-4" aria-live="polite">
            {error && <p role="alert" className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
            {message && !error && <p role="status" className="border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{message}</p>}
          </div>
        )}

        <div id="overview" className="scroll-mt-20" />
        <section aria-label="Account overview" className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Total orders", value: stats.totalOrders, note: "All time" },
            { label: "In progress", value: stats.activeOrders, note: "On their way" },
            { label: "Delivered", value: stats.deliveredOrders, note: "Completed" },
            { label: "Saved addresses", value: stats.savedAddresses, note: "Delivery places" },
          ].map((item) => (
            <article key={item.label} className="border border-onyx/10 bg-white p-4 sm:p-5">
              <p className="text-[9px] uppercase tracking-[.18em] text-onyx/50">{item.label}</p>
              <p className="mt-2 font-serif text-3xl tabular-nums">{item.value}</p>
              <p className="mt-1 text-[10px] text-onyx/45">{item.note}</p>
            </article>
          ))}
        </section>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.1fr_.9fr]">
          <section aria-labelledby="track-heading" className={card}>
            <p className={eyebrow}>Live tracking</p>
            <h2 id="track-heading" className="mt-2 font-serif text-2xl">{activeOrder ? `Order ${activeOrder.orderNumber}` : "No active orders"}</h2>
            {activeOrder ? (
              <>
                <ol className="mt-6 grid grid-cols-5 gap-1" aria-label={`Order status: ${statusLabel(activeOrder.status)}`}>
                  {TRACK_STEPS.map((step, index) => {
                    const reached = index <= trackIndex;
                    return (
                      <li key={step.label} className="flex flex-col items-center text-center">
                        <span className={`h-2.5 w-full ${reached ? "bg-gold-deep" : "bg-onyx/10"}`} aria-hidden="true" />
                        <span className={`mt-2 text-[9px] uppercase leading-tight tracking-[.12em] ${reached ? "text-onyx" : "text-onyx/40"}`}>{step.label}</span>
                      </li>
                    );
                  })}
                </ol>
                <p className="mt-6 text-sm text-onyx/70">
                  Placed {shortDate(activeOrder.placedAt)}
                  {activeOrder.estimatedDeliveryAt ? ` · Expected by ${shortDate(activeOrder.estimatedDeliveryAt)}` : ""}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href={`/account/orders/${activeOrder.id}`} className="bg-onyx px-5 py-3 text-[10px] uppercase tracking-[.18em] text-white transition hover:bg-onyx/85">View order</Link>
                  <Link href="/track" className="border border-onyx/20 px-5 py-3 text-[10px] uppercase tracking-[.18em] transition hover:border-gold-deep">Track any order</Link>
                </div>
              </>
            ) : (
              <p className="mt-4 text-sm text-onyx/60">When you place an order, its live progress appears here.</p>
            )}
          </section>

          <section aria-labelledby="complete-heading" className={card}>
            <p className={eyebrow}>Account health</p>
            <h2 id="complete-heading" className="mt-2 font-serif text-2xl">Profile {completeness.percent}% complete</h2>
            <div className="mt-4 h-1.5 w-full bg-onyx/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completeness.percent} aria-label="Profile completeness">
              <div className="h-1.5 bg-gold-deep transition-all" style={{ width: `${completeness.percent}%` }} />
            </div>
            {completeness.missing.length > 0 ? (
              <ul className="mt-5 space-y-3">
                {completeness.missing.map((item) => (
                  <li key={item.label}>
                    <a href={item.href} className="flex items-center justify-between gap-3 border border-onyx/10 px-4 py-3 text-sm transition hover:border-gold-deep">
                      <span>{item.label}</span>
                      <span className="text-[10px] uppercase tracking-[.16em] text-gold-deep">Do it →</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 text-sm text-green-800">Everything is in place. Checkout will be quick.</p>
            )}
          </section>
        </div>

        <section id="orders" aria-labelledby="orders-heading" className={`${card} mt-6 scroll-mt-20`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className={eyebrow}>Purchases</p>
              <h2 id="orders-heading" className="mt-2 font-serif text-2xl">Recent orders</h2>
            </div>
            <Link href="/account/orders" className="text-[10px] uppercase tracking-[.18em] text-gold-deep underline underline-offset-4">View all orders</Link>
          </div>
          {orders.length ? (
            <ul className="mt-5 divide-y divide-onyx/10">
              {orders.map((order) => (
                <li key={order.id}>
                  <Link href={`/account/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4 transition hover:bg-stone-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
                    <div>
                      <p className="font-medium">Order {order.orderNumber}</p>
                      <p className="mt-1 text-xs text-onyx/50">{shortDate(order.placedAt)}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`border px-2.5 py-1 text-[9px] uppercase tracking-[.14em] ${STATUS_TONE[order.status] ?? "border-onyx/20 text-onyx/70"}`}>{statusLabel(order.status)}</span>
                      <span className="font-serif text-lg tabular-nums">{money(order.grandTotal)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 border border-dashed border-onyx/20 p-8 text-center">
              <p className="font-serif text-xl">No orders yet</p>
              <p className="mt-2 text-sm text-onyx/60">Your orders and their tracking will appear here.</p>
              <Link href="/" className="mt-5 inline-block bg-onyx px-5 py-3 text-[10px] uppercase tracking-[.18em] text-white">Start shopping</Link>
            </div>
          )}
        </section>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_1fr]">
          <section id="profile" aria-labelledby="profile-heading" className={`${card} scroll-mt-20`}>
            <p className={eyebrow}>Your details</p>
            <h2 id="profile-heading" className="mt-2 font-serif text-2xl">Personal profile</h2>
            <form onSubmit={saveProfile} className="mt-6 space-y-5" noValidate>
              <label className="block text-xs font-medium">
                Full name
                <input required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className={input} />
                {name.trim().length > 0 && name.trim().length < 2 && <span className="mt-1 block text-[11px] text-red-700">Enter at least 2 characters.</span>}
              </label>
              <label className="block text-xs font-medium">
                Email address
                <span className="mt-2 flex items-center justify-between gap-3 border border-onyx/10 bg-stone-100 px-4 py-3 text-sm text-onyx/60">
                  <span className="truncate">{customer.email}</span>
                  <span className={`shrink-0 text-[10px] uppercase tracking-[.14em] ${emailVerified ? "text-green-700" : "text-amber-700"}`}>{emailVerified ? "Verified" : "Not verified"}</span>
                </span>
                <span className="mt-1 block text-[11px] text-onyx/45">Email is used for sign-in and cannot be changed here.</span>
              </label>
              <label className="block text-xs font-medium">
                Mobile number
                <input inputMode="numeric" autoComplete="tel" maxLength={10} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit mobile number" className={input} />
                {phone !== "" && !PHONE.test(phone) && <span className="mt-1 block text-[11px] text-red-700">Enter a valid 10-digit number starting with 6 to 9.</span>}
                <span className="mt-1 block text-[11px] text-onyx/45">Used for delivery updates and courier calls.</span>
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" disabled={busy === "profile" || !profileDirty || !profileValid} className="bg-onyx px-6 py-3.5 text-[10px] uppercase tracking-[.2em] text-white transition hover:bg-onyx/85 disabled:cursor-not-allowed disabled:opacity-40">
                  {busy === "profile" ? "Saving…" : "Save changes"}
                </button>
                {profileDirty && (
                  <button type="button" onClick={() => { setName(savedName); setPhone(savedPhone); }} className="text-[10px] uppercase tracking-[.18em] text-onyx/55 underline underline-offset-4">Discard</button>
                )}
              </div>
            </form>
          </section>

          <section id="privacy" aria-labelledby="privacy-heading" className={`${card} scroll-mt-20`}>
            <p className={eyebrow}>Privacy & communication</p>
            <h2 id="privacy-heading" className="mt-2 font-serif text-2xl">Your choices</h2>
            <p className="mt-2 text-xs leading-5 text-onyx/60">Order and delivery messages are always sent. These settings control everything else. You can change them any time.</p>
            <div className="mt-6 divide-y divide-onyx/10">
              {[
                { key: "personalization" as const, title: "Personalised recommendations", note: "Use your browsing and purchases to suggest products." },
                { key: "marketing" as const, title: "Offers and new arrivals", note: "Occasional emails about sales, festivals and new collections." },
                { key: "cartReminders" as const, title: "Cart reminders", note: "A reminder if you leave items in your bag." },
              ].map((item) => (
                <label key={item.key} className="flex cursor-pointer items-start justify-between gap-4 py-4">
                  <span>
                    <span className="block text-sm font-medium">{item.title}</span>
                    <span className="mt-1 block text-xs text-onyx/55">{item.note}</span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={consents[item.key]}
                    disabled={busy === "privacy"}
                    onChange={(event) => void saveConsent(item.key, event.target.checked)}
                    className="mt-1 h-5 w-5 shrink-0 accent-[#8a6d3b]"
                    aria-label={item.title}
                  />
                </label>
              ))}
            </div>
            <p className="mt-5 text-[11px] leading-5 text-onyx/45">Changes are recorded in your account history. Read our privacy policy to see how we use your data.</p>
          </section>
        </div>

        <div id="addresses" className="mt-6 scroll-mt-20">
          <AddressBook initial={addresses} />
        </div>

        <nav aria-label="Account shortcuts" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Link href="/wishlist" className="border border-onyx/15 bg-white px-4 py-4 text-center text-[10px] uppercase tracking-[.16em] transition hover:border-gold-deep">Wishlist</Link>
          <Link href="/account/activity" className="border border-onyx/15 bg-white px-4 py-4 text-center text-[10px] uppercase tracking-[.16em] transition hover:border-gold-deep">Recently viewed</Link>
          <Link href="/support" className="border border-onyx/15 bg-white px-4 py-4 text-center text-[10px] uppercase tracking-[.16em] transition hover:border-gold-deep">Help & support</Link>
          <Link href="/track" className="border border-onyx/15 bg-white px-4 py-4 text-center text-[10px] uppercase tracking-[.16em] transition hover:border-gold-deep">Track an order</Link>
        </nav>

        <footer className="mt-8 flex flex-wrap justify-between gap-3 border-t border-onyx/10 pt-5 text-[11px] text-onyx/45">
          <span>JEEVA · Your account is private and personal.</span>
          <Link href="/" className="underline underline-offset-4">Continue shopping</Link>
        </footer>
      </div>
    </main>
  );
}
