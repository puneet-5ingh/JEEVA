import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/customer-auth";
import { db } from "@/lib/db";
import CompletePaymentButton from "@/components/account/CompletePaymentButton";
import { paymentRetryState } from "@/lib/order-payment-retry";

export const metadata = { title: "My orders" };

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ page?: string }>;

export default async function CustomerOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const customer = await getCustomerSession();
  if (!customer) redirect("/account/login");
  const params = await searchParams;
  const parsedPage = Number(params.page ?? "1");
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const pageSize = 20;
  const [total, orders] = await Promise.all([
    db.order.count({ where: { userId: customer.id } }),
    db.order.findMany({
      where: { userId: customer.id },
      orderBy: { placedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true, orderNumber: true, status: true, grandTotal: true, placedAt: true, estimatedDeliveryAt: true, isDemo: true,
        payments: { select: { provider: true, status: true, providerOrderId: true } },
        stockReservations: { select: { status: true, expiresAt: true } },
      },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (page > pages) redirect("/account/orders?page=" + pages);
  const money = (value: unknown) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value ?? 0));
  const date = (value: Date) => value.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  return (
    <main className="min-h-screen bg-[#f7f5f0] px-4 py-10 text-onyx sm:px-7 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <Link href="/account" className="text-xs underline underline-offset-4">← Back to my account</Link>
        <header className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-[9px] uppercase tracking-[.25em] text-gold-deep">Your JEEVA purchases</p><h1 className="mt-2 font-serif text-4xl">Order history</h1><p className="mt-2 text-xs text-onyx/55">{total} order{total === 1 ? "" : "s"} on your account</p></div>
          <Link href="/categories" className="border border-onyx px-5 py-3 text-[9px] uppercase tracking-[.16em]">Continue shopping</Link>
        </header>
        <section className="mt-8 border border-onyx/10 bg-white px-5 sm:px-7">
          {orders.length ? orders.map((order) => {
            const retry = paymentRetryState({ ...order, reservations: order.stockReservations });
            return (
            <article key={order.id} className="flex flex-col justify-between gap-3 border-b border-onyx/10 py-5 last:border-0 sm:flex-row sm:flex-wrap sm:items-center">
              <div><p className="text-sm font-semibold">{order.orderNumber}</p><p className="mt-1 text-xs text-onyx/55">Placed {date(order.placedAt)} · <span className="capitalize">{order.status.toLowerCase().replaceAll("_", " ")}</span></p>{order.estimatedDeliveryAt && <p className="mt-1 text-xs text-onyx/45">Estimated delivery {date(order.estimatedDeliveryAt)}</p>}</div>
              <div className="flex items-center justify-between gap-5 sm:justify-end"><p className="text-sm tabular-nums">{money(order.grandTotal)}</p><Link href={"/account/orders/" + order.id} className="border border-onyx/20 px-4 py-2.5 text-[9px] uppercase tracking-[.14em] transition hover:border-gold-deep">View details</Link></div>
              {retry.state === "open" && <div className="sm:basis-full sm:text-right"><CompletePaymentButton orderId={order.id} holdUntil={retry.holdUntil.toISOString()} compact /></div>}
              {retry.state === "expired" && <p className="text-xs text-alert sm:basis-full sm:text-right">Payment not completed in time. Items were released; please order again.</p>}
            </article>
            );
          }) : <div className="py-16 text-center"><p className="font-serif text-2xl">No orders yet</p><p className="mt-2 text-sm text-onyx/55">Your JEEVA orders will appear here.</p><Link href="/categories" className="mt-5 inline-block underline underline-offset-4">Explore the collection</Link></div>}
        </section>
        {pages > 1 && <nav aria-label="Order history pages" className="mt-6 flex items-center justify-between text-xs"><span>Page {page} of {pages}</span><div className="flex gap-2">{page > 1 && <Link href={"/account/orders?page=" + (page - 1)} className="border border-onyx/20 px-4 py-2">Previous</Link>}{page < pages && <Link href={"/account/orders?page=" + (page + 1)} className="border border-onyx/20 px-4 py-2">Next</Link>}</div></nav>}
      </div>
    </main>
  );
}
