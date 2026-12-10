"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AddressBook from "@/components/account/AddressBook";

type Customer = { id: string; name: string | null; email: string; phone: string | null };
type Order = { id: string; orderNumber: string; status: string; grandTotal: number; placedAt: string; estimatedDeliveryAt: string | null };
type Address = { id: string; label: string | null; fullName: string; phone: string; line1: string; line2: string | null; landmark: string | null; city: string; state: string; pincode: string; isDefault: boolean; createdAt?: Date };
type Props = {
  customer: Customer;
  orders: Order[];
  addresses: Address[];
  stats: { totalOrders: number; activeOrders: number; deliveredOrders: number; savedAddresses: number };
};

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const date = (value: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
const statusLabel = (value: string) => value.toLowerCase().replaceAll("_", " ");

export default function AccountDashboard({ customer, orders, addresses, stats }: Props) {
  const router = useRouter();
  const [name, setName] = useState(customer.name ?? "");
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const field = "mt-2 w-full border border-onyx/15 bg-white px-4 py-3 text-sm outline-none transition focus:border-gold-deep";

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await fetch("/api/customer/profile", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to save profile.");
      setName(data.customer?.name ?? name);
      setPhone(data.customer?.phone ?? "");
      setMessage("Your profile has been updated.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save profile.");
    } finally { setBusy(false); }
  }

  async function logout() {
    setLoggingOut(true); setError("");
    try {
      const response = await fetch("/api/customer/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Unable to sign out. Please try again.");
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign out.");
      setLoggingOut(false);
    }
  }

  const firstName = (customer.name ?? "").trim().split(/\s+/)[0] || "there";
  const initials = (customer.name ?? customer.email).trim().split(/[\s@]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");

  return (
    <main className="min-h-screen bg-[#f7f5f0] px-4 py-9 text-onyx sm:px-7 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="relative overflow-hidden bg-onyx px-6 py-8 text-ivory sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full border border-gold/20" />
          <div className="pointer-events-none absolute -right-2 -top-8 h-48 w-48 rounded-full border border-gold/15" />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-gold/60 font-serif text-xl text-gold">{initials || "J"}</div>
              <div>
                <p className="text-[9px] uppercase tracking-[.3em] text-gold">JEEVA private account</p>
                <h1 className="mt-2 font-serif text-3xl sm:text-4xl">Welcome back, {firstName}.</h1>
                <p className="mt-2 text-xs text-ivory/60">Your profile, orders and saved details in one place.</p>
              </div>
            </div>
            <button type="button" onClick={() => void logout()} disabled={loggingOut} className="border border-ivory/30 px-5 py-3 text-[9px] uppercase tracking-[.2em] transition hover:border-gold hover:text-gold disabled:opacity-50">{loggingOut ? "Signing out…" : "Sign out"}</button>
          </div>
        </header>

        {error && <p role="alert" className="mt-4 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

        <section aria-label="Account overview" className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Total orders", value: stats.totalOrders, note: "All your orders" },
            { label: "In progress", value: stats.activeOrders, note: "Orders on their way" },
            { label: "Delivered", value: stats.deliveredOrders, note: "Successfully delivered" },
            { label: "Saved addresses", value: stats.savedAddresses, note: "Delivery destinations" },
          ].map((item) => <article key={item.label} className="border border-onyx/10 bg-white p-4 sm:p-5"><p className="text-[9px] uppercase tracking-[.18em] text-onyx/50">{item.label}</p><p className="mt-2 font-serif text-3xl tabular-nums">{item.value}</p><p className="mt-1 text-[10px] text-onyx/45">{item.note}</p></article>)}
        </section>

        <nav aria-label="Account shortcuts" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Link href="/wishlist" className="border border-onyx/15 bg-white px-4 py-4 text-center text-[9px] uppercase tracking-[.16em] transition hover:border-gold-deep">♡ My wishlist</Link>
          <Link href="/account/activity" className="border border-onyx/15 bg-white px-4 py-4 text-center text-[9px] uppercase tracking-[.16em] transition hover:border-gold-deep">Recently viewed</Link>
          <Link href="/support" className="border border-onyx/15 bg-white px-4 py-4 text-center text-[9px] uppercase tracking-[.16em] transition hover:border-gold-deep">Help & support</Link>
          <Link href="/track" className="border border-onyx/15 bg-white px-4 py-4 text-center text-[9px] uppercase tracking-[.16em] transition hover:border-gold-deep">Track an order</Link>
        </nav>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[.85fr_1.15fr]">
          <section className="border border-onyx/10 bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-3"><div><p className="text-[9px] uppercase tracking-[.22em] text-gold-deep">Your details</p><h2 className="mt-2 font-serif text-2xl">Personal profile</h2></div><span className="text-[9px] uppercase tracking-wider text-onyx/40">Customer</span></div>
            <form onSubmit={save} className="mt-6 space-y-4">
              <label className="block text-xs">Full name<input required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className={field} /></label>
              <label className="block text-xs">Email address<input readOnly value={customer.email} className={field + " bg-stone-100 text-onyx/55"} /><span className="mt-1 block text-[10px] text-onyx/40">Email is used for sign-in and cannot be changed here.</span></label>
              <label className="block text-xs">Mobile number<input inputMode="numeric" autoComplete="tel" maxLength={10} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit mobile number" className={field} /></label>
              {message && <p role="status" className="text-xs text-green-700">{message}</p>}
              {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
              <button type="submit" disabled={busy || name.trim().length < 2 || (phone !== "" && !/^[6-9][0-9]{9}$/.test(phone))} className="w-full bg-onyx px-5 py-3.5 text-[9px] uppercase tracking-[.2em] text-white transition hover:bg-onyx/85 disabled:opacity-40">{busy ? "Saving changes…" : "Save profile changes"}</button>
            </form>
          </section>

          <section className="border border-onyx/10 bg-white p-5 sm:p-7">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[9px] uppercase tracking-[.22em] text-gold-deep">Your purchases</p><h2 className="mt-2 font-serif text-2xl">Recent orders</h2></div><Link href="/account/orders" className="text-[9px] uppercase tracking-[.16em] underline underline-offset-4">View all orders ↗</Link></div>
            {orders.length ? <div className="mt-5 divide-y divide-onyx/10">{orders.map((order) => <Link href={"/account/orders/" + order.id} key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-4 transition hover:bg-stone-50"><div className="min-w-0"><p className="text-xs font-semibold">{order.orderNumber}</p><p className="mt-1 text-[10px] text-onyx/50">{date(order.placedAt)} · <span className="capitalize">{statusLabel(order.status)}</span></p></div><div className="text-right"><p className="text-sm tabular-nums">{money(order.grandTotal)}</p>{order.estimatedDeliveryAt && <p className="mt-1 text-[10px] text-onyx/45">Est. {date(order.estimatedDeliveryAt)}</p>}</div></Link>)}</div> : <div className="mt-5 border border-dashed border-onyx/15 px-5 py-9 text-center"><p className="font-serif text-xl">Your next favourite is waiting.</p><p className="mt-2 text-xs text-onyx/55">Orders placed while signed in will appear here.</p><Link href="/categories" className="mt-5 inline-block border border-onyx px-5 py-3 text-[9px] uppercase tracking-[.16em]">Explore JEEVA</Link></div>}
          </section>
        </div>

        <div className="mt-6"><AddressBook initial={addresses} /></div>
        <footer className="mt-8 flex flex-wrap justify-between gap-3 border-t border-onyx/10 pt-5 text-[10px] text-onyx/45"><span>JEEVA · Your account is private and personal.</span><Link href="/" className="underline underline-offset-4">Continue shopping</Link></footer>
      </div>
    </main>
  );
}
