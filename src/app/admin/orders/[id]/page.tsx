import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePagePermission } from "@/lib/admin-page-guard";
import { hasPermission } from "@/lib/permissions";
import OrderStatusControl from "@/components/admin/OrderStatusControl";
import ShipmentDispatchForm from "@/components/admin/ShipmentDispatchForm";
import ShipmentProgressForm from "@/components/admin/ShipmentProgressForm";
import ReturnRequestControl from "@/components/admin/ReturnRequestControl";
import OrderFinanceControls from "@/components/admin/OrderFinanceControls";
import RefundReconcileControl from "@/components/admin/RefundReconcileControl";
import CourierBookingPanel from "@/components/admin/CourierBookingPanel";
import ReturnPickupPanel from "@/components/admin/ReturnPickupPanel";
import { isShiprocketConfigured } from "@/lib/shiprocket";

export const dynamic = "force-dynamic";

function money(value: { toString(): string }) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value.toString()));
}

function label(value: string) {
  return value.replaceAll("_", " ").toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function addressValue(value: unknown, key: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const field = (value as Record<string, unknown>)[key];
  return typeof field === "string" ? field : "";
}

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const actor = await requirePagePermission("orders:read", `/admin/orders/${id}`);
  const isOwner = actor.isOwner;
  const can = (permission: Parameters<typeof hasPermission>[2]) => hasPermission(actor.role, actor.permissions, permission);

  const order = await db.order.findUnique({
    where: { id },
    include: {
      items: { include: { seller: { select: { id: true, name: true, businessName: true } }, returns: { orderBy: { createdAt: "desc" }, include: { pickup: true } } } },
      payments: { orderBy: { createdAt: "desc" } },
      shipments: {
        include: {
          events: { orderBy: { occurredAt: "desc" } },
          items: { select: { quantity: true, orderItem: { select: { product: { select: { weightGrams: true } } } } } },
        },
        orderBy: { createdAt: "desc" },
      },
      history: { orderBy: { createdAt: "desc" } },
      refunds: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!order) notFound();

  const sellerLedger = !isOwner ? [] : await db.sellerLedgerEntry.findMany({ where: { orderId: order.id }, include: { seller: { select: { name: true, businessName: true } } }, orderBy: { createdAt: "asc" } });

  const address = order.shippingAddress;
  const fullAddress = [
    addressValue(address, "fullName"),
    addressValue(address, "line1"),
    addressValue(address, "line2"),
    addressValue(address, "landmark"),
    [
      addressValue(address, "city"),
      addressValue(address, "state"),
      addressValue(address, "pincode"),
    ].filter(Boolean).join(", "),
    addressValue(address, "country"),
  ].filter(Boolean);

  return (
    <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
      <header className="border-b border-[#B99A68]/25">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-6">
          <Link href="/admin" className="font-display text-3xl tracking-[0.2em]">JEEVA</Link>
          <Link href="/admin/orders" className="text-xs uppercase tracking-[0.15em] text-[#D9BD8D]">
            All orders
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10">
        <Link href="/admin/orders" className="text-xs uppercase tracking-[0.15em] text-[#A7A198] hover:text-[#D9BD8D]">
          ← Back to orders
        </Link>

        <div className="mt-7 flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="mb-2 text-xs uppercase tracking-[0.2em] text-[#B99A68]">
              Order details
            </p>
            <h1 className="font-display text-3xl sm:text-5xl">{order.orderNumber}</h1>
            <p className="mt-3 text-sm text-[#A7A198]">
              Placed {new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeStyle: "short" }).format(order.placedAt)}
            </p>
            {order.isDemo && <p className="mt-2 text-xs uppercase tracking-wider text-amber-400">Demo order — not a live customer sale</p>}
          </div>
          <span className="border border-[#B99A68]/40 px-4 py-2 text-xs uppercase tracking-[0.12em] text-[#D9BD8D]">
            {label(order.status)}
          </span>
        </div>

        <div className="mt-9 grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="space-y-6">
            <section className="border border-[#B99A68]/25 bg-[#111111] p-6">
              <h2 className="mb-5 font-display text-2xl">Items ordered</h2>
              <div className="space-y-4">
                {order.items.map((item) => (
                  <div key={item.id} className="flex flex-wrap justify-between gap-4 border-b border-[#B99A68]/15 pb-4 last:border-0 last:pb-0">
                    <div>
                      <p className="text-sm font-medium text-[#E8D8BD]">{item.titleSnapshot}</p>
                      <p className="mt-1 text-xs text-[#A7A198]">
                        SKU: {item.skuSnapshot} · Qty: {item.quantity}
                      </p>
                      <p className="mt-1 text-xs text-[#A7A198]">
                        {[item.sizeSnapshot, item.colorSnapshot].filter(Boolean).join(" · ")}
                      </p>
                      {isOwner && (<>
                      <p className="mt-2 text-xs text-[#777168]">Internal supplier: {item.sellerBusinessNameSnapshot || item.sellerNameSnapshot || item.seller?.businessName || item.seller?.name || "Not mapped"}</p>
                      <p className="mt-1 text-xs text-[#777168]">Supplier cost snapshot: {item.sellerCostPriceSnapshot ? money(item.sellerCostPriceSnapshot) : "Not recorded"} · Commission: {item.commissionTypeSnapshot ? label(item.commissionTypeSnapshot) : "Not recorded"} {item.commissionValueSnapshot ? item.commissionTypeSnapshot === "PERCENTAGE" ? item.commissionValueSnapshot.toString() + "%" : money(item.commissionValueSnapshot) : ""}</p>
                      </>)}
                      {item.returns.map((returnItem) => (
                        <div key={returnItem.id} className="mt-3 border border-[#B99A68]/20 p-3">
                          <p className="text-xs text-[#D9BD8D]">Return request · Qty {returnItem.quantity} · {label(returnItem.status)}</p>
                          <p className="mt-1 text-xs text-[#A7A198]">Reason: {returnItem.reason}</p>
                          {returnItem.details && <p className="mt-1 text-xs text-[#A7A198]">{returnItem.details}</p>}
                          {returnItem.decisionNote && <p className="mt-1 text-xs text-[#777168]">Decision: {returnItem.decisionNote}</p>}
                          {can("returns:manage") && <ReturnPickupPanel orderId={order.id} returnId={returnItem.id} returnStatus={returnItem.status} pickup={returnItem.pickup ? { state: returnItem.pickup.state, trackingNumber: returnItem.pickup.trackingNumber, courier: returnItem.pickup.courier, providerStatus: returnItem.pickup.providerStatus, lastProviderError: returnItem.pickup.lastProviderError } : null} shiprocketConfigured={isShiprocketConfigured()} demo={order.isDemo} />}
                          {can("returns:manage") && <ReturnRequestControl orderId={order.id} returnId={returnItem.id} status={returnItem.status} demo={order.isDemo} />}
                        </div>
                      ))}
                    </div>
                    <div className="text-right text-sm tabular-nums">
                      {money(item.lineTotal)}
                      <p className="mt-1 text-xs text-[#777168]">
                        {money(item.unitPrice)} each
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 space-y-2 border-t border-[#B99A68]/20 pt-5 text-sm">
                <div className="flex justify-between text-[#A7A198]"><span>Subtotal</span><span>{money(order.subtotal)}</span></div>
                <div className="flex justify-between text-[#A7A198]"><span>Discount</span><span>-{money(order.discountTotal)}</span></div>
                <div className="flex justify-between text-[#A7A198]"><span>Shipping</span><span>{money(order.shippingTotal)}</span></div>
                <div className="flex justify-between text-[#A7A198]"><span>Tax</span><span>{money(order.taxTotal)}</span></div>
                <div className="flex justify-between border-t border-[#B99A68]/20 pt-4 text-lg font-medium text-[#E8D8BD]">
                  <span>Order total</span><span>{money(order.grandTotal)}</span>
                </div>
              </div>
            </section>

            {isOwner && (
            <section className="border border-[#B99A68]/25 bg-[#111111] p-6">
              <h2 className="mb-5 font-display text-2xl">Supplier settlement ledger</h2>
              <p className="mb-4 text-xs text-[#777168]">Internal owner-only supplier accounting. Ledger entries are shown exactly as recorded; no estimated payout is marked as paid.</p>
              {sellerLedger.length ? <div className="space-y-3">{sellerLedger.map((entry) => (
                <div key={entry.id} className="flex flex-wrap justify-between gap-3 border-b border-[#B99A68]/15 pb-3 last:border-0">
                  <div><p className="text-sm text-[#E8D8BD]">{entry.seller.businessName || entry.seller.name}</p><p className="mt-1 text-xs text-[#A7A198]">{label(entry.entryType)}{entry.description ? " · " + entry.description : ""}</p><p className="mt-1 text-[10px] text-[#777168]">{new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short"}).format(entry.createdAt)}{entry.reference ? " · Ref: " + entry.reference : ""}</p></div>
                  <p className="text-sm tabular-nums text-[#D9BD8D]">{money(entry.amount)}</p>
                </div>
              ))}</div> : <p className="text-sm text-[#A7A198]">No supplier ledger entries are recorded for this order yet.</p>}
            </section>
            )}

            <section className="border border-[#B99A68]/25 bg-[#111111] p-6">
              <h2 className="mb-5 font-display text-2xl">Order status history</h2>
              <div className="space-y-5">
                {order.history.map((entry) => (
                  <div key={entry.id} className="border-l border-[#B99A68]/50 pl-4">
                    <p className="text-sm text-[#E8D8BD]">{label(entry.status)}</p>
                    {entry.note && <p className="mt-1 text-xs text-[#A7A198]">{entry.note}</p>}
                    <p className="mt-1 text-[11px] text-[#777168]">
                      {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(entry.createdAt)}
                      {" · "}{entry.source}
                    </p>
                  </div>
                ))}
                {order.history.length === 0 && <p className="text-sm text-[#A7A198]">No status history recorded.</p>}
              </div>
            </section>

            <section className="border border-[#B99A68]/25 bg-[#111111] p-6">
              <h2 className="mb-5 font-display text-2xl">Shipping information</h2>
              <p className="text-sm text-[#E8D8BD]">{order.shippingMethodName || "Shipping method not recorded"}</p>
              {fullAddress.map((line, index) => (
                <p key={index} className="mt-1 text-sm text-[#A7A198]">{line}</p>
              ))}
              {order.estimatedDeliveryAt && (
                <p className="mt-4 text-sm text-[#D9BD8D]">
                  Estimated delivery: {new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(order.estimatedDeliveryAt)}
                </p>
              )}
              {order.shipments.map((shipment) => (
                <div key={shipment.id} className="mt-5 border-t border-[#B99A68]/20 pt-4 text-sm">
                  <p className="text-[#E8D8BD]">{shipment.courier || "Courier not assigned"}</p>
                  <p className="mt-1 text-xs text-[#A7A198]">Tracking number: {shipment.trackingNumber || "Not assigned"}</p>
                  {shipment.trackingUrl && (
                    <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-[#D9BD8D] underline">
                      Open courier tracking
                    </a>
                  )}
                  <ShipmentProgressForm
                    orderId={order.id}
                    shipmentId={shipment.id}
                    shipmentStatus={shipment.status}
                    events={shipment.events.map((event) => ({
                      status: event.status,
                      location: event.location,
                      note: event.note,
                      occurredAt: event.occurredAt.toISOString(),
                    }))}
                    disabled={order.isDemo || !can("shipping:manage") || Boolean(shipment.bookingState && shipment.bookingState !== "CANCELLED")}
                  />
                  {!order.isDemo && can("shipping:manage") && (
                    <CourierBookingPanel
                      orderId={order.id}
                      shipmentId={shipment.id}
                      shipmentStatus={shipment.status}
                      bookingState={shipment.bookingState}
                      trackingNumber={shipment.trackingNumber}
                      courier={shipment.courier}
                      labelUrl={shipment.labelUrl}
                      manifestUrl={shipment.manifestUrl}
                      lastProviderError={shipment.lastProviderError}
                      providerStatus={shipment.providerStatus}
                      pickupScheduledAt={shipment.pickupScheduledAt?.toISOString() ?? null}
                      ndrReason={shipment.ndrReason}
                      ndrAttempts={shipment.ndrAttempts}
                      canBook={["CONFIRMED", "PROCESSING", "PACKING", "SHIPPED"].includes(order.status)}
                      shiprocketConfigured={isShiprocketConfigured()}
                      defaultWeightGrams={Math.max(50, shipment.items.reduce((sum, item) => sum + item.quantity * (item.orderItem.product.weightGrams || 400), 0))}
                    />
                  )}
                  {shipment.status === "CREATED" &&
                    !shipment.bookingState &&
                    (order.status === "PACKING" || order.status === "SHIPPED") &&
                    !order.isDemo &&
                    can("shipping:manage") && (
                      <ShipmentDispatchForm orderId={order.id} shipmentId={shipment.id} />
                    )}
                </div>
              ))}
            </section>
          </div>

          <aside className="space-y-6">
            <section className="border border-[#B99A68]/25 bg-[#111111] p-6">
              <h2 className="mb-5 font-display text-2xl">Customer</h2>
              <p className="text-sm text-[#E8D8BD]">{order.email}</p>
              <p className="mt-2 text-sm text-[#A7A198]">{order.phone || "Phone not provided"}</p>
              <p className="mt-2 text-xs text-[#777168]">
                {order.userId ? "Registered customer" : "Guest checkout"}
              </p>
            </section>

            <section className="border border-[#B99A68]/25 bg-[#111111] p-6">
              <h2 className="mb-5 font-display text-2xl">Payment</h2>
              <p className="text-sm text-[#E8D8BD]">{order.paymentMethodLabel || "Not specified"}</p>
              {order.payments.map((payment) => (
                <div key={payment.id} className="mt-4 border-t border-[#B99A68]/15 pt-4">
                  <p className="text-xs text-[#A7A198]">{payment.provider} · {payment.method || "Method unavailable"}</p>
                  <p className="mt-1 text-sm text-[#D9BD8D]">{label(payment.status)}</p>
                  <p className="mt-1 text-sm">{money(payment.amount)}</p>
                </div>
              ))}
              {isOwner && (<>
              {order.refunds.map((refund) => (
                <div key={refund.id} className="mt-4 border-t border-[#B99A68]/15 pt-4 text-xs text-[#A7A198]">
                  Refund: {money(refund.amount)} · {label(refund.status)}
                  <RefundReconcileControl orderId={order.id} refundId={refund.id} status={refund.status} providerRefundId={refund.providerRefundId} />
                </div>
              ))}
              <OrderFinanceControls
                orderId={order.id}
                payments={order.payments.map((payment) => ({ id: payment.id, provider: payment.provider, status: payment.status, amount: payment.amount.toString(), providerPaymentId: payment.providerPaymentId }))}
                demo={order.isDemo}
                delivered={order.status === "DELIVERED"}
                returns={order.items.flatMap((item) => item.returns.map((returnItem) => ({ id: returnItem.id, status: returnItem.status, title: item.titleSnapshot, quantity: returnItem.quantity })))}
              />
              </>)}
            </section>

            <section className="border border-[#B99A68]/40 bg-[#15130F] p-6">
              <p className="mb-2 text-xs uppercase tracking-[0.2em] text-[#B99A68]">Owner action</p>
              <h2 className="mb-5 font-display text-2xl">Update order</h2>
              {can("orders:update") ? <OrderStatusControl orderId={order.id} currentStatus={order.status} /> : <p className="text-xs text-[#777168]">You can view this order but not change its status.</p>}
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
