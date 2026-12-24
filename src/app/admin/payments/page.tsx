import Link from "next/link";
import { istDayStart } from "@/lib/ist";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePagePermission } from "@/lib/admin-page-guard";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

export const metadata = { title: "Payments" };

export const dynamic = "force-dynamic";

const PROVIDERS = ["RAZORPAY", "COD"] as const;
const STATUS_GROUPS = {
  success: ["CAPTURED", "COD_COLLECTED"],
  failed: ["FAILED"],
  pending: ["CREATED", "PROCESSING", "COD_PENDING"],
  refunded: ["REFUNDED", "PARTIALLY_REFUNDED"],
} as const;
type StatusGroup = keyof typeof STATUS_GROUPS;
const NAME: Record<string, string> = { RAZORPAY: "Razorpay", COD: "Cash on Delivery" };
const PAGE_SIZE = 40;

function money(value: { toString(): string } | number | null | undefined) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value?.toString() ?? 0));
}
function when(value: Date) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(value);
}
function validDate(value?: string) {
  // A filter date means that whole day in India (12:00 am IST), not UTC midnight.
  return istDayStart(value);
}
/** Show enough of a provider reference to search for it, not the whole thing. */
function maskRef(value: string | null) {
  if (!value) return "—";
  return value.length <= 10 ? value : `${value.slice(0, 6)}…${value.slice(-4)}`;
}
function tone(status: string) {
  if (status === "CAPTURED" || status === "COD_COLLECTED") return "border-emerald-600/40 text-emerald-800";
  if (status === "FAILED") return "border-red-500/40 text-red-800";
  if (status === "REFUNDED" || status === "PARTIALLY_REFUNDED") return "border-sky-500/40 text-sky-800";
  return "border-amber-500/40 text-amber-800";
}
const cardCls = "border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5";
const labelCls = "grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]";
const fieldCls = "border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A] [color-scheme:dark]";

export default async function PaymentMonitoringPage({ searchParams }: {
  searchParams: Promise<{ provider?: string; status?: string; from?: string; to?: string; page?: string }>;
}) {
  const actor = await requirePagePermission("payments:read", "/admin/payments");
  const params = await searchParams;
  const provider = (PROVIDERS as readonly string[]).includes(params.provider ?? "") ? (params.provider as (typeof PROVIDERS)[number]) : undefined;
  const statusGroup = (Object.keys(STATUS_GROUPS) as StatusGroup[]).includes(params.status as StatusGroup) ? (params.status as StatusGroup) : undefined;
  const from = validDate(params.from);
  const toDate = validDate(params.to);
  const to = toDate ? new Date(toDate.getTime() + 86400000) : undefined;
  const parsedPage = Number(params.page ?? "1");
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 10000) : 1;

  const dateWhere: Prisma.PaymentWhereInput = from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {};
  const base: Prisma.PaymentWhereInput = { ...dateWhere, order: { isDemo: false } };
  const where: Prisma.PaymentWhereInput = {
    ...base,
    ...(provider ? { provider } : {}),
    ...(statusGroup ? { status: { in: [...STATUS_GROUPS[statusGroup]] } } : {}),
  };

  const [rows, total, byStatus, byProvider, refunds, abandoned] = await Promise.all([
    db.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, provider: true, status: true, providerStatus: true, amount: true, currency: true,
        providerOrderId: true, providerPaymentId: true, createdAt: true, capturedAt: true, failureReason: true,
        order: { select: { id: true, orderNumber: true, status: true } },
      },
    }),
    db.payment.count({ where }),
    db.payment.groupBy({ by: ["status"], where: { ...base, ...(provider ? { provider } : {}) }, _count: { _all: true }, _sum: { amount: true } }),
    db.payment.groupBy({ by: ["provider", "status"], where: base, _count: { _all: true }, _sum: { amount: true } }),
    db.refund.aggregate({ where: { status: "PROCESSED", order: { isDemo: false }, ...(from || to ? { createdAt: dateWhere.createdAt as Prisma.DateTimeFilter } : {}), ...(provider ? { payment: { provider } } : {}) }, _count: { _all: true }, _sum: { amount: true } }),
    // Unpaid attempts and COD on cancelled orders: money that will never arrive, so not "pending".
    db.payment.count({ where: { ...base, ...(provider ? { provider } : {}), status: { in: [...STATUS_GROUPS.pending] }, order: { isDemo: false, status: "CANCELLED" } } }),
  ]);

  const count = (statuses: readonly string[]) => byStatus.filter((r) => statuses.includes(r.status)).reduce((n, r) => n + r._count._all, 0);
  const totalCount = byStatus.reduce((n, r) => n + r._count._all, 0);
  const openPending = count(STATUS_GROUPS.pending) - abandoned;
  const stats = [
    { label: "Total payments", value: totalCount.toLocaleString("en-IN") },
    { label: "Successful", value: count(STATUS_GROUPS.success).toLocaleString("en-IN"), tone: "text-emerald-800" },
    { label: "Pending", value: openPending.toLocaleString("en-IN"), tone: "text-amber-800" },
    { label: "Closed (order cancelled)", value: abandoned.toLocaleString("en-IN") },
    { label: "Failed", value: count(STATUS_GROUPS.failed).toLocaleString("en-IN"), tone: "text-red-800" },
    { label: "Refunds processed", value: `${refunds._count._all} · ${money(refunds._sum.amount)}`, tone: "text-sky-800" },
  ];

  const gatewayRows = PROVIDERS.map((p) => {
    const items = byProvider.filter((r) => r.provider === p);
    const success = items.filter((r) => (STATUS_GROUPS.success as readonly string[]).includes(r.status) || (STATUS_GROUPS.refunded as readonly string[]).includes(r.status));
    return {
      provider: p,
      transactions: items.reduce((n, r) => n + r._count._all, 0),
      successCount: success.reduce((n, r) => n + r._count._all, 0),
      successAmount: success.reduce((n, r) => n + Number(r._sum.amount ?? 0), 0),
      pending: items.filter((r) => (STATUS_GROUPS.pending as readonly string[]).includes(r.status)).reduce((n, r) => n + r._count._all, 0),
    };
  });

  const qs = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = { provider, status: statusGroup, from: params.from, to: params.to, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    const s = next.toString();
    return s ? `/admin/payments?${s}` : "/admin/payments";
  };
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const chip = (active: boolean) => `border px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] transition ${active ? "border-[#0A0A0A] bg-[#0A0A0A]/15 text-[#0A0A0A]" : "border-black/10 text-[#5C5C5C] hover:border-[#0A0A0A]/50"}`;

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Payments · Monitoring"
        title="Payment monitoring"
        description="Every payment record across Razorpay and COD. Customer contact details are intentionally hidden on this page."
        actions={
          <Link href="/admin/settings/payment-gateway" className="border border-[#0A0A0A]/40 px-4 py-2.5 text-[11px] uppercase tracking-[0.18em] text-[#0A0A0A] transition hover:border-[#0A0A0A]">Gateway settings →</Link>
        }
      />

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${count(STATUS_GROUPS.failed) || openPending ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{count(STATUS_GROUPS.failed) || openPending ? `${count(STATUS_GROUPS.failed)} failed and ${openPending} pending payments in this view` : "No failed or pending payment in this view"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · payments</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Payments brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">{totalCount.toLocaleString("en-IN")} payments · {count(STATUS_GROUPS.success).toLocaleString("en-IN")} successful · {openPending.toLocaleString("en-IN")} pending · {count(STATUS_GROUPS.failed).toLocaleString("en-IN")} failed · refunds {refunds._count._all}.</p>
      </section>

      <section aria-label="Payment totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((st) => (
          <article key={st.label} className={cardCls}>
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{st.label}</p>
            <p className={`mt-3 font-display text-2xl tabular-nums ${st.tone ?? "text-[#0A0A0A]"}`}>{st.value}</p>
          </article>
        ))}
      </section>

      <section aria-labelledby="gateway-summary" className="mt-10 space-y-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Gateways</p>
          <h2 id="gateway-summary" className="mt-1.5 font-display text-2xl">Gateway-wise summary</h2>
        </div>
        <div className="overflow-x-auto border border-[#0A0A0A]/20">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-[#EFEFEF] text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">
              <tr className="border-b border-[#0A0A0A]/20">
                <th scope="col" className="px-5 py-3 font-semibold">Sr. No.</th>
                <th scope="col" className="px-5 py-3 font-semibold">Gateway</th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">Transactions</th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">Successful</th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">Successful amount</th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0A0A0A]/15">
              {gatewayRows.map((g, index) => (
                <tr key={g.provider} className="transition hover:bg-[#FFFFFF]">
                  <td className="px-5 py-3 tabular-nums text-[#5C5C5C]">{index + 1}</td>
                  <td className="px-5 py-3 font-medium">{NAME[g.provider]}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{g.transactions}</td>
                  <td className="px-5 py-3 text-right tabular-nums text-emerald-800">{g.successCount}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{money(g.successAmount)}</td>
                  <td className="px-5 py-3 text-right tabular-nums text-amber-800">{g.pending}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-label="Payment filters" className="mt-10 space-y-4 border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 w-20 text-[10px] uppercase tracking-[0.18em] text-[#8A8A8A]">Gateway</span>
          <Link className={chip(!provider)} href={qs({ provider: undefined, page: undefined })}>All</Link>
          {PROVIDERS.map((p) => <Link key={p} className={chip(provider === p)} href={qs({ provider: p, page: undefined })}>{NAME[p]}</Link>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 w-20 text-[10px] uppercase tracking-[0.18em] text-[#8A8A8A]">Status</span>
          <Link className={chip(!statusGroup)} href={qs({ status: undefined, page: undefined })}>All</Link>
          {(Object.keys(STATUS_GROUPS) as StatusGroup[]).map((st) => <Link key={st} className={chip(statusGroup === st)} href={qs({ status: st, page: undefined })}>{st}</Link>)}
        </div>
        <form className="flex flex-wrap items-end gap-3 border-t border-[#0A0A0A]/15 pt-4" action="/admin/payments">
          {provider && <input type="hidden" name="provider" value={provider} />}
          {statusGroup && <input type="hidden" name="status" value={statusGroup} />}
          <label className={labelCls}>From<input type="date" name="from" defaultValue={params.from ?? ""} className={fieldCls} /></label>
          <label className={labelCls}>To<input type="date" name="to" defaultValue={params.to ?? ""} className={fieldCls} /></label>
          <button className="bg-[#0A0A0A] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#0A0A0A]">Apply dates</button>
          {(params.from || params.to) && <Link href={qs({ from: undefined, to: undefined, page: undefined })} className="pb-2.5 text-[11px] text-[#5C5C5C] underline underline-offset-4">Clear dates</Link>}
        </form>
      </section>

      <section aria-label="Payment records" className="mt-6 overflow-hidden border border-[#0A0A0A]/20">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <caption className="sr-only">Payment records</caption>
            <thead className="bg-[#EFEFEF] text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">
              <tr className="border-b border-[#0A0A0A]/20">
                {["Sr. No.", "Date & time", "Order", "Gateway", "Status", "Provider state", "Amount", "Provider reference", "Transaction"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 text-left font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0A0A0A]/15">
              {rows.map((p, index) => (
                <tr key={p.id} className="transition hover:bg-[#FFFFFF]">
                  <td className="px-4 py-3 tabular-nums text-[#5C5C5C]">{(page - 1) * PAGE_SIZE + index + 1}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-[#5C5C5C]">{when(p.createdAt)}</td>
                  <td className="px-4 py-3">
                    {actor.isOwner || actor.permissions.includes("orders:read") ? (
                      <Link href={`/admin/orders/${p.order.id}`} className="text-[#0A0A0A] underline underline-offset-4">{p.order.orderNumber}</Link>
                    ) : (
                      p.order.orderNumber
                    )}
                  </td>
                  <td className="px-4 py-3">{NAME[p.provider] ?? p.provider}</td>
                  <td className="px-4 py-3">
                    <span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${tone(p.status)}`}>{p.status.replaceAll("_", " ").toLowerCase()}</span>
                  </td>
                  <td className="px-4 py-3 text-[#5C5C5C]" title={p.failureReason ?? undefined}>{p.providerStatus ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(p.amount)}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#5C5C5C]" title={actor.isOwner ? p.providerOrderId ?? undefined : undefined}>
                    {actor.isOwner ? p.providerOrderId ?? "—" : maskRef(p.providerOrderId)}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#5C5C5C]">{actor.isOwner ? p.providerPaymentId ?? "—" : maskRef(p.providerPaymentId)}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan={9} className="px-4 py-12 text-center text-sm text-[#5C5C5C]">No payments match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <nav aria-label="Pagination" className="flex items-center justify-between border-t border-[#0A0A0A]/20 bg-[#EFEFEF] px-4 py-3 text-[11px] text-[#5C5C5C]">
          <span>{total.toLocaleString("en-IN")} payments · page {page} of {pages}</span>
          <span className="flex gap-4">
            {page > 1 ? <Link className="text-[#0A0A0A] underline underline-offset-4" href={qs({ page: String(page - 1) })}>← Previous</Link> : <span className="opacity-40">← Previous</span>}
            {page < pages ? <Link className="text-[#0A0A0A] underline underline-offset-4" href={qs({ page: String(page + 1) })}>Next →</Link> : <span className="opacity-40">Next →</span>}
          </span>
        </nav>
      </section>

      <aside aria-label="Monitoring notes" className="mt-8 border-l-2 border-[#0A0A0A]/60 bg-[#FFFFFF] p-4 text-xs leading-6 text-[#5C5C5C]">
        Customer names, emails and phone numbers are intentionally not shown here. Staff see masked provider references. Demo orders are excluded.
      </aside>
    </main>
  );
}
