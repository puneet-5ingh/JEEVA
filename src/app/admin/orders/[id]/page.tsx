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

export const metadata = { title: "Order details" };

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
      items: { include: { seller: { select: { id: true, name: true, businessName: true } }, returns: { orderBy: { createdAt: "desc" }, include: { pickup: true, inspection: true } } } },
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
      coupon: { select: { code: true } },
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

  const num = (value: { toString(): string }) => Number(value.toString());
  const expectedTotal = num(order.subtotal) - num(order.discountTotal) + num(order.shippingTotal) + num(order.taxTotal) + num(order.codFee);
  const totalsMismatch = Math.abs(expectedTotal - num(order.grandTotal)) > 0.009;

  return (
    <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
      <header className="border-b border-[#B99A68]/20 bg-[#0D0D0C]">
        <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8">
          <nav aria-label="Breadcrumb" className="text-[11px] uppercase tracking-[0.16em] text-[#8F887E]">
            <Link href="/admin/orders" className="hover:text-[#E7C990]">Orders</Link>
            <span aria-hidden="true" className="mx-2">/</span>
            <span className="text-[#C9C1B5]">{order.orderNumber}</span>
          </nav>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-5">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#B99A68]">Order details</p>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl">{order.orderNumber}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#A7A198]">
                Placed {new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeStyle: "short" }).format(order.placedAt)}
                {order.isDemo && <span className="border border-warn/40 px-2 py-0.5 text-[10px] uppercase tracking-wider text-warn">Demo · not a live sale</span>}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="border border-[#E7C990]/50 bg-[#B99A68]/10 px-4 py-2 text-xs uppercase tracking-[0.14em] text-[#E7C990]">{label(order.status)}</span>
              <Link href="/admin/orders" className="border border-[#B99A68]/40 px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-[#D9BD8D] transition hover:border-[#E7C990]">All orders</Link>
            </div>
          </div>

          <dl className="mt-7 grid gap-px bg-[#B99A68]/15 sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-[#111111] p-4">
              <dt className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Order total</dt>
              <dd className="mt-1.5 font-display text-2xl tabular-nums text-[#E7C990]">{money(order.grandTotal)}</dd>
            </div>
            <div className="bg-[#111111] p-4">
              <dt className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Payment</dt>
              <dd className="mt-1.5 text-sm text-[#E8D8BD]">{order.payments[0] ? `${label(order.payments[0].status)} · ${order.payments[0].provider}` : "Not recorded"}</dd>
            </div>
            <div className="bg-[#111111] p-4">
              <dt className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Shipment</dt>
              <dd className="mt-1.5 text-sm text-[#E8D8BD]">{order.shipments[0] ? label(order.shipments[0].status) : "Not dispatched"}</dd>
            </div>
            <div className="bg-[#111111] p-4">
              <dt className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Customer</dt>
              <dd className="mt-1.5 truncate text-sm text-[#E8D8BD]">{order.email}</dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <div className="mt-9 grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="space-y-6">
            <section className="border border-[#B99A68]/20 bg-[#111111] p-6">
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
                      {(item.offerTitleSnapshot || Number(item.sellerShippingWaiver) > 0) && (
                        <p className="mt-2 text-xs text-[#D9BD8D]">
                          Seller offer{item.offerTitleSnapshot ? `: ${item.offerTitleSnapshot}` : ""}
                          {item.listPriceSnapshot && Number(item.listPriceSnapshot) > Number(item.unitPrice) ? ` · list ${money(item.listPriceSnapshot)} each` : ""}
                          {isOwner ? ` · seller funds ${money(Number(item.sellerOfferDiscount) + Number(item.sellerShippingWaiver))}${Number(item.sellerShippingWaiver) > 0 ? ` (incl. ${money(item.sellerShippingWaiver)} free delivery)` : ""}, deducted from the payable` : ""}
                        </p>
                      )}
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
                          {can("returns:manage") && <ReturnRequestControl orderId={order.id} returnId={returnItem.id} status={returnItem.status} demo={order.isDemo} quantity={returnItem.quantity} inspection={returnItem.inspection ? { condition: returnItem.inspection.condition, restockQty: returnItem.inspection.restockQty, damagedQty: returnItem.inspection.damagedQty, note: returnItem.inspection.note, inspectedAt: returnItem.inspection.inspectedAt.toISOString() } : null} />}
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
                <div className="flex justify-between text-[#A7A198]"><span>Discount{order.coupon ? ` (${order.coupon.code})` : ""}</span><span>-{money(order.discountTotal)}</span></div>
                <div className="flex justify-between text-[#A7A198]"><span>Shipping</span><span>{money(order.shippingTotal)}</span></div>
                {num(order.codFee) > 0 && <div className="flex justify-between text-[#A7A198]"><span>COD fee</span><span>{money(order.codFee)}</span></div>}
                <div className="flex justify-between text-[#A7A198]"><span>Tax</span><span>{money(order.taxTotal)}</span></div>
                <div className="flex justify-between border-t border-[#B99A68]/20 pt-4 text-lg font-medium text-[#E8D8BD]">
                  <span>Order total</span><span>{money(order.grandTotal)}</span>
                </div>
                {totalsMismatch && <p className="pt-2 text-xs text-warn">Check totals: line items add up to {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(expectedTotal)}, but the recorded total differs. Verify before refunding or invoicing.</p>}
              </div>
            </section>

            {isOwner && (
            <section className="border border-[#B99A68]/20 bg-[#111111] p-6">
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

            <section className="border border-[#B99A68]/20 bg-[#111111] p-6">
              <h2 className="mb-5 font-display text-2xl">Order status history</h2>
              <div className="space-y-5">
                {order.history.map((entry) => (
                  <div key={entry.id} className="border-l-2 border-[#B99A68]/40 pl-4">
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

            <section className="border border-[#B99A68]/20 bg-[#111111] p-6">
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
            <section className="border border-[#B99A68]/20 bg-[#111111] p-6">
              <h2 className="mb-5 font-display text-2xl">Customer</h2>
              <a href={`mailto:${order.email}`} className="block break-all text-sm text-[#E8D8BD] underline-offset-4 hover:underline">{order.email}</a>
              {order.phone ? <a href={`tel:${order.phone}`} className="mt-2 block text-sm text-[#A7A198] underline-offset-4 hover:underline">{order.phone}</a> : <p className="mt-2 text-sm text-[#A7A198]">Phone not provided</p>}
              <p className="mt-2 text-xs text-[#777168]">
                {order.userId ? "Registered customer" : "Guest checkout"}
              </p>
              {order.userId && <Link href={`/admin/customers/${order.userId}`} className="mt-3 inline-block text-[11px] uppercase tracking-[0.14em] text-[#E7C990] hover:underline">View customer profile</Link>}
            </section>

            <section className="border border-[#B99A68]/20 bg-[#111111] p-6">
              <h2 className="mb-5 font-display text-2xl">Payment</h2>
              <p className="text-sm text-[#E8D8BD]">{order.paymentMethodLabel || "Not specified"}</p>
              {order.payments.map((payment) => (
                <div key={payment.id} className="mt-4 border-t border-[#B99A68]/15 pt-4">
                  <p className="text-xs text-[#A7A198]">{payment.provider} · {payment.method || "Method unavailable"}</p>
                  <p className="mt-1 text-sm"><span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${payment.status === "CAPTURED" || payment.status === "COD_COLLECTED" ? "border-ok/40 text-ok" : payment.status === "FAILED" ? "border-alert/40 text-alert" : "border-warn/40 text-warn"}`}>{label(payment.status)}</span></p>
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
                payments={order.payments.filter((payment) => payment.provider === "RAZORPAY" || payment.provider === "COD").map((payment) => ({ id: payment.id, provider: payment.provider as "RAZORPAY" | "COD", status: payment.status, amount: payment.amount.toString(), providerPaymentId: payment.providerPaymentId }))}
                demo={order.isDemo}
                delivered={order.status === "DELIVERED"}
                returns={order.items.flatMap((item) => item.returns.map((returnItem) => ({ id: returnItem.id, status: returnItem.status, title: item.titleSnapshot, quantity: returnItem.quantity })))}
              />
              </>)}
            </section>

            <section className="border border-[#B99A68]/30 bg-[#15130F] p-6">
              <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Order actions</p>
              <h2 className="mb-5 font-display text-2xl">Change status</h2>
              {can("orders:update") ? <OrderStatusControl orderId={order.id} currentStatus={order.status} /> : <p className="text-xs text-[#777168]">You can view this order but not change its status.</p>}
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
