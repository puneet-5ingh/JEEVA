"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import CodVerifyForm from "@/components/shop/CodVerifyForm";

/** Parses an API response without throwing on HTML/empty bodies (e.g. a proxy error page). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readJson(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

/** Turns browser-level failures (offline, dropped connection) into plain language. */
function friendlyError(err: unknown, fallback: string): string {
  if (err instanceof TypeError) {
    return "We could not reach JEEVA. Please check your internet connection and try again.";
  }
  return err instanceof Error && err.message ? err.message : fallback;
}


type ShippingOption = {
  id: string;
  name: string;
  shipping: number;
  subtotal: number;
  total: number;
  discount?: number;
  /** Savings already in the item prices (deals and seller offers / seller codes). */
  savings?: number;
  sellerFreeShipping?: boolean;
  coupon?: { code: string; ok: boolean; message: string; kind?: "SELLER" | "STORE" } | null;
  minDays: number;
  maxDays: number;
  earliest: string;
  latest: string;
};

type Quote = {
  serviceable: boolean;
  pincode: string;
  city: string | null;
  state: string | null;
  codAvailable: boolean;
  onlinePaymentEnabled?: boolean;
  onlineGateway?: "RAZORPAY" | null;
  parcels?: number;
  options: ShippingOption[];
};

type PlacedOrder = {
  orderNumber: string;
  total: number;
  estimatedDeliveryAt: string | null;
  trackingUrl: string | null;
  paymentMethod: "COD" | "ONLINE";
  needsReview?: boolean;
  codVerificationRequired?: boolean;
  email?: string;
};

type RazorpaySuccessResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: { name: string; email: string; contact: string };
  theme: { color: string };
  modal: { ondismiss: () => void };
  handler: (response: RazorpaySuccessResponse) => void | Promise<void>;
};

type RazorpayInstance = {
  open: () => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
};

const formatINR = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

const dateLabel = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.getElementById("razorpay-checkout-script") as HTMLScriptElement | null;

    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = "razorpay-checkout-script";
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutClient() {
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    line1: "",
    line2: "",
    landmark: "",
    city: "",
    state: "",
    pincode: "",
  });

  const [quote, setQuote] = useState<Quote | null>(null);
  const [selectedMethod, setSelectedMethod] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "ONLINE">("COD");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [placing, setPlacing] = useState(false);
  const [checkoutLocked, setCheckoutLocked] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<PlacedOrder | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");

  function updateField(name: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [name]: value }));
    if (name === "pincode") {
      setQuote(null);
      setSelectedMethod("");
    }
  }

  async function checkDelivery(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await loadQuote(appliedCoupon);
  }

  async function applyCoupon(code: string) {
    // A new coupon changes the total: never reuse the old idempotency key.
    idempotencyKey.current = null;
    setAppliedCoupon(code);
    await loadQuote(code, selectedMethod);
  }

  async function loadQuote(couponCode: string, keepMethod?: string) {
    setLoading(true);
    setError("");
    setQuote(null);
    setSelectedMethod("");

    try {
      const response = await fetch("/api/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pincode: form.pincode, ...(couponCode ? { couponCode } : {}) }),
      });

      const data = await readJson(response);

      if (!response.ok) {
        throw new Error(data.error || "Unable to check delivery. Please try again.");
      }

      const result = data as Quote;
      setQuote(result);

      if (!result.codAvailable && result.onlinePaymentEnabled) {
        setPaymentMethod("ONLINE");
      }

      const firstOption = result.options.find((option) => option.id === keepMethod) ?? result.options[0];

      if (firstOption) {
        setSelectedMethod(firstOption.id);

        if (!form.city && result.city) {
          setForm((current) => ({ ...current, city: result.city ?? "" }));
        }

        if (!form.state && result.state) {
          setForm((current) => ({ ...current, state: result.state ?? "" }));
        }
      }
    } catch (err) {
      setError(friendlyError(err, "Unable to check delivery. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function placeOrder() {
    if (!quote || !selectedOption) {
      setError("Please check delivery and select a shipping option first.");
      return;
    }

    if (paymentMethod === "COD" && !quote.codAvailable) {
      setError(
        quote.onlinePaymentEnabled
          ? "Cash on Delivery is not available for this PIN code. Please choose online payment."
          : "Cash on Delivery is not available for this PIN code, and online payment is coming soon. Please contact JEEVA support.",
      );
      return;
    }

    if (paymentMethod === "ONLINE" && !quote.onlinePaymentEnabled) {
      setError("Online payment is coming soon. Please use Cash on Delivery.");
      return;
    }

    // Seller offer codes work with online payment too; JEEVA store coupons stay Cash on Delivery only.
    if (paymentMethod === "ONLINE" && selectedOption?.coupon?.ok && selectedOption.coupon.kind !== "SELLER") {
      setError("Coupons currently apply to Cash on Delivery orders only. Remove the coupon or choose Cash on Delivery.");
      return;
    }

    setError("");
    setPlacing(true);
    setCheckoutLocked(true);

    // Reuse the same idempotency key when retrying an uncertain request.
    const key = idempotencyKey.current ?? crypto.randomUUID();
    idempotencyKey.current = key;

    try {
      if (paymentMethod === "COD") {
        const response = await fetch("/api/checkout/place-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            shippingMethodId: selectedMethod,
            paymentMethod: "COD",
            idempotencyKey: key,
            ...(selectedOption?.coupon?.ok ? { couponCode: selectedOption.coupon.code } : {}),
          }),
        });

        const data = await readJson(response);

        if (!response.ok) {
          idempotencyKey.current = null;
          throw new Error(data.error || "Unable to place your COD order.");
        }

        if (!data.trackingToken) {
          throw new Error("Order was received, but the tracking link could not be created. Please contact JEEVA support with your order number.");
        }

        setPlacedOrder({
          orderNumber: data.orderNumber,
          total: Number(data.total),
          estimatedDeliveryAt: data.estimatedDeliveryAt ?? null,
          trackingUrl: `/track?token=${encodeURIComponent(data.trackingToken)}`,
          paymentMethod: "COD",
          codVerificationRequired: Boolean(data.codVerificationRequired),
          email: form.email,
        });
        return;
      }

      // Create the pending order with the gateway the owner selected. The
      // server decides the provider; this request never names one.
      const createResponse = await fetch("/api/checkout/online/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          shippingMethodId: selectedMethod,
          idempotencyKey: key,
          ...(selectedOption?.coupon?.ok && selectedOption.coupon.kind === "SELLER" ? { couponCode: selectedOption.coupon.code } : {}),
        }),
      });

      const createData = await readJson(createResponse);

      if (!createResponse.ok) {
        throw new Error(createData.error || "Unable to start online payment.");
      }

      if (createData.gateway !== "RAZORPAY") {
        throw new Error("Online payment is temporarily unavailable. Please try again shortly.");
      }

      const razorpayData = createData.razorpay;

      if (
        !razorpayData?.keyId ||
        !razorpayData?.orderId ||
        !razorpayData?.amount ||
        !razorpayData?.currency
      ) {
        throw new Error("The payment gateway returned incomplete order details. Please retry.");
      }

      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || !window.Razorpay) {
        throw new Error("Unable to load Razorpay checkout. Please check your internet connection and retry.");
      }

      const razorpay = new window.Razorpay({
        key: razorpayData.keyId,
        amount: Number(razorpayData.amount),
        currency: razorpayData.currency,
        name: "JEEVA",
        description: `Payment for order ${createData.orderNumber}`,
        order_id: razorpayData.orderId,
        prefill: {
          name: form.fullName,
          email: form.email,
          contact: form.phone,
        },
        theme: { color: "#9D9D9D" },
        modal: {
          ondismiss: () => {
            setPlacing(false);
            setCheckoutLocked(false);
            setError("Payment window closed. Your order is not confirmed. You can retry payment.");
          },
        },
        handler: async (paymentResponse) => {
          try {
            setError("");

            const verifyResponse = await fetch("/api/checkout/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: paymentResponse.razorpay_order_id,
                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                razorpay_signature: paymentResponse.razorpay_signature,
              }),
            });

            const verifyData = await readJson(verifyResponse);

            if (!verifyResponse.ok || !verifyData.ok) {
              throw new Error(
                verifyData.error ||
                verifyData.message ||
                "Payment verification could not be completed. Please contact JEEVA support before retrying.",
              );
            }

            setPlacedOrder({
              orderNumber: verifyData.orderNumber || createData.orderNumber,
              total: Number(createData.total),
              estimatedDeliveryAt: createData.estimatedDeliveryAt ?? null,
              trackingUrl: !verifyData.needsReview && verifyData.trackingToken ? `/track?token=${encodeURIComponent(verifyData.trackingToken)}` : null,
              paymentMethod: "ONLINE",
              needsReview: Boolean(verifyData.needsReview),
            });
          } catch (verifyError) {
            setError(
              verifyError instanceof Error
                ? verifyError.message
                : "Payment verification failed. Please contact JEEVA support.",
            );
            setCheckoutLocked(false);
          } finally {
            setPlacing(false);
          }
        },
      });

      razorpay.open();
    } catch (err) {
      setError(friendlyError(err, "Unable to complete checkout. Please retry."));
      setPlacing(false);
      setCheckoutLocked(false);
    }
  }

  const selectedOption = quote?.options.find((option) => option.id === selectedMethod);

  if (placedOrder) {
    return (
      <main className="min-h-[65vh] py-20 sm:py-28">
        <Container>
          <div className="mx-auto max-w-2xl border border-onyx/15 p-8 text-center sm:p-12">
            <p className="text-xs uppercase tracking-luxe text-gold">
              JEEVA / Order confirmation
            </p>
            <h1 className="mt-5 font-display text-4xl sm:text-5xl">
              Thank you for your order.
            </h1>
            <p className="mt-5 text-sm leading-7 text-mist">
              {placedOrder.needsReview
                ? "Your payment was received. Our team needs to review stock availability before confirming your order. Please do not make another payment."
                : placedOrder.paymentMethod === "COD"
                  ? "Your Cash on Delivery order has been received. Our team will review and confirm it before dispatch."
                  : "Your online payment has been verified and your order is confirmed."}
            </p>

            {placedOrder.codVerificationRequired && placedOrder.email && (
              <CodVerifyForm orderNumber={placedOrder.orderNumber} email={placedOrder.email} />
            )}

            <div className="mt-9 border-y border-onyx/15 py-6 text-left">
              <div className="flex justify-between gap-4 text-sm">
                <span className="text-mist">Order number</span>
                <strong className="text-right">{placedOrder.orderNumber}</strong>
              </div>
              <div className="mt-4 flex justify-between gap-4 text-sm">
                <span className="text-mist">Order total</span>
                <strong>{formatINR(placedOrder.total)}</strong>
              </div>
              <div className="mt-4 flex justify-between gap-4 text-sm">
                <span className="text-mist">Payment</span>
                <strong>{placedOrder.paymentMethod === "COD" ? "Cash on Delivery" : "Paid online"}</strong>
              </div>
              {placedOrder.estimatedDeliveryAt && (
                <div className="mt-4 flex justify-between gap-4 text-sm">
                  <span className="text-mist">Estimated delivery by</span>
                  <strong>
                    {dateLabel(placedOrder.estimatedDeliveryAt)}
                  </strong>
                </div>
              )}
            </div>

            <p className="mt-6 text-xs leading-6 text-mist">
              {placedOrder.needsReview
                ? "Keep your order number for reference. JEEVA support will review your order and contact you."
                : placedOrder.paymentMethod === "COD"
                  ? "Keep your order number for reference. Payment is due when your package is delivered."
                  : "Keep your order number for reference. Your payment has been verified."}
            </p>

            {placedOrder.trackingUrl && (
              <Link
                href={placedOrder.trackingUrl}
                className="mt-8 inline-flex border border-gold px-8 py-4 text-xs uppercase tracking-luxe text-onyx transition hover:bg-gold hover:text-white"
              >
                Track your order
              </Link>
            )}

            <Link
              href="/"
              className="mt-8 inline-flex bg-onyx px-8 py-4 text-xs uppercase tracking-luxe text-white transition hover:bg-gold"
            >
              Continue shopping
            </Link>
          </div>
        </Container>
      </main>
    );
  }

  return (
    <main className="min-h-[65vh] py-16 sm:py-24">
      <Container>
        <p className="text-xs uppercase tracking-luxe text-mist">JEEVA / Checkout</p>
        <h1 className="mt-3 font-display text-5xl sm:text-6xl">Delivery details</h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-mist">
          Enter your contact and delivery information. We will check delivery availability
          and calculate the shipping charge before you place your order.
        </p>

        <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_380px]">
          <form onSubmit={checkDelivery} className="space-y-8">
            <fieldset disabled={checkoutLocked} className="space-y-8">
            <section className="border-t border-onyx/15 pt-7">
              <h2 className="font-display text-2xl">Contact information</h2>

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <label className="block text-sm">
                  Full name *
                  <input
                    required
                    maxLength={100}
                    autoComplete="name"
                    value={form.fullName}
                    onChange={(e) => updateField("fullName", e.target.value)}
                    className="mt-2 w-full border border-onyx/20 bg-transparent px-4 py-3 outline-none focus:border-gold"
                    placeholder="Your full name"
                  />
                </label>

                <label className="block text-sm">
                  Email address *
                  <input
                    required
                    type="email"
                    maxLength={254}
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => updateField("email", e.target.value)}
                    className="mt-2 w-full border border-onyx/20 bg-transparent px-4 py-3 outline-none focus:border-gold"
                    placeholder="you@example.com"
                  />
                </label>

                <label className="block text-sm sm:col-span-2">
                  Mobile number *
                  <input
                    required
                    type="tel"
                    inputMode="numeric"
                    pattern="[6-9][0-9]{9}"
                    maxLength={10}
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                    className="mt-2 w-full border border-onyx/20 bg-transparent px-4 py-3 outline-none focus:border-gold"
                    placeholder="10-digit mobile number"
                  />
                </label>
              </div>
            </section>

            <section className="border-t border-onyx/15 pt-7">
              <h2 className="font-display text-2xl">Delivery address</h2>

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <label className="block text-sm sm:col-span-2">
                  Address line 1 *
                  <input
                    required
                    maxLength={180}
                    autoComplete="address-line1"
                    value={form.line1}
                    onChange={(e) => updateField("line1", e.target.value)}
                    className="mt-2 w-full border border-onyx/20 bg-transparent px-4 py-3 outline-none focus:border-gold"
                    placeholder="House number, building, street"
                  />
                </label>

                <label className="block text-sm sm:col-span-2">
                  Address line 2
                  <input
                    maxLength={180}
                    autoComplete="address-line2"
                    value={form.line2}
                    onChange={(e) => updateField("line2", e.target.value)}
                    className="mt-2 w-full border border-onyx/20 bg-transparent px-4 py-3 outline-none focus:border-gold"
                    placeholder="Area, locality (optional)"
                  />
                </label>

                <label className="block text-sm">
                  Landmark
                  <input
                    maxLength={120}
                    value={form.landmark}
                    onChange={(e) => updateField("landmark", e.target.value)}
                    className="mt-2 w-full border border-onyx/20 bg-transparent px-4 py-3 outline-none focus:border-gold"
                    placeholder="Nearby landmark"
                  />
                </label>

                <label className="block text-sm">
                  PIN code *
                  <input
                    required
                    inputMode="numeric"
                    pattern="[1-9][0-9]{5}"
                    maxLength={6}
                    autoComplete="postal-code"
                    value={form.pincode}
                    onChange={(e) => updateField("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="mt-2 w-full border border-onyx/20 bg-transparent px-4 py-3 outline-none focus:border-gold"
                    placeholder="6-digit PIN code"
                  />
                </label>

                <label className="block text-sm">
                  City *
                  <input
                    required
                    maxLength={100}
                    autoComplete="address-level2"
                    value={form.city}
                    onChange={(e) => updateField("city", e.target.value)}
                    className="mt-2 w-full border border-onyx/20 bg-transparent px-4 py-3 outline-none focus:border-gold"
                    placeholder="City"
                  />
                </label>

                <label className="block text-sm">
                  State *
                  <input
                    required
                    maxLength={100}
                    autoComplete="address-level1"
                    value={form.state}
                    onChange={(e) => updateField("state", e.target.value)}
                    className="mt-2 w-full border border-onyx/20 bg-transparent px-4 py-3 outline-none focus:border-gold"
                    placeholder="State"
                  />
                </label>
              </div>
            </section>

            <div className="border-t border-onyx/15 pt-7">
              <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                {loading ? "Checking delivery..." : "Check delivery options"}
              </Button>

              {error && (
                <p role="alert" className="mt-5 border border-alert/40 bg-alert-soft p-4 text-sm text-alert">
                  {error}
                </p>
              )}
            </div>
            </fieldset>
          </form>

          <aside className="h-fit border border-onyx/15 p-6 sm:p-8">
            <h2 className="font-display text-2xl">Delivery & payment</h2>

            {!quote ? (
              <p className="mt-5 text-sm leading-7 text-mist">
                Enter your PIN code and check delivery options to see available shipping
                methods, estimated delivery and COD eligibility.
              </p>
            ) : (
              <>
                <p className="mt-5 text-sm">
                  Delivery to <strong>{quote.pincode}</strong>
                  {quote.city ? ` · ${quote.city}` : ""}
                  {quote.state ? `, ${quote.state}` : ""}
                </p>
                {(quote.parcels ?? 1) > 1 && (
                  <p className="mt-3 rounded-[12px] bg-[#F5F5F5] px-4 py-3 text-[12px] leading-5 text-neutral-600">
                    <strong className="text-neutral-900">Arrives in {quote.parcels} parcels.</strong> Your items come from {quote.parcels} different sellers, so they ship separately and may arrive on different days. The delivery charge below is paid once for the whole order.
                  </p>
                )}

                <div className="mt-6 space-y-4">
                  {quote.options.map((option) => (
                    <label key={option.id} className="flex cursor-pointer gap-3 border border-onyx/15 p-4">
                      <input
                        type="radio"
                        disabled={checkoutLocked}
                        name="shippingMethod"
                        value={option.id}
                        checked={selectedMethod === option.id}
                        onChange={() => setSelectedMethod(option.id)}
                        className="mt-1 accent-onyx"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-3 text-sm font-medium">
                          <span>{option.name}</span>
                          <span>{option.shipping === 0 ? "Free" : formatINR(option.shipping)}</span>
                        </span>
                        <span className="mt-2 block text-xs leading-5 text-mist">
                          Estimated delivery: {dateLabel(option.earliest)} – {dateLabel(option.latest)}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>

                <div className="mt-7 border-t border-onyx/15 pt-5">
                  <div className="flex justify-between text-sm">
                    <span className="text-mist">Items subtotal</span>
                    <span>{formatINR(selectedOption?.subtotal ?? quote.options[0]?.subtotal ?? 0)}</span>
                  </div>
                  {selectedOption?.savings ? (
                    <div className="mt-3 flex justify-between text-sm text-gold-deep">
                      <span>Offers applied{selectedOption.coupon?.ok && selectedOption.coupon.kind === "SELLER" ? ` (incl. code ${selectedOption.coupon.code})` : ""}</span>
                      <span>You save {formatINR(selectedOption.savings)}</span>
                    </div>
                  ) : null}
                  {selectedOption?.discount ? (
                    <div className="mt-3 flex justify-between text-sm text-gold-deep">
                      <span>Coupon {selectedOption.coupon?.code}</span>
                      <span>−{formatINR(selectedOption.discount)}</span>
                    </div>
                  ) : null}
                  <div className="mt-3 flex justify-between text-sm">
                    <span className="text-mist">Shipping</span>
                    <span>{selectedOption ? formatINR(selectedOption.shipping) : "—"}</span>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Coupon code"
                      aria-label="Coupon code"
                      disabled={checkoutLocked || loading}
                      className="min-w-0 flex-1 border border-onyx/20 bg-white px-3 py-2 text-xs uppercase tracking-wider outline-none focus:border-onyx"
                    />
                    {appliedCoupon ? (
                      <button type="button" disabled={checkoutLocked || loading} onClick={() => { setCouponInput(""); void applyCoupon(""); }} className="border border-onyx/20 px-3 py-2 text-[10px] uppercase tracking-luxe">Remove</button>
                    ) : (
                      <button type="button" disabled={checkoutLocked || loading || couponInput.trim().length < 3} onClick={() => void applyCoupon(couponInput.trim())} className="border border-onyx px-3 py-2 text-[10px] uppercase tracking-luxe disabled:opacity-40">Apply</button>
                    )}
                  </div>
                  {selectedOption?.coupon?.ok && selectedOption.coupon.kind !== "SELLER" && paymentMethod === "ONLINE" && (
                    <p className="mt-2 text-xs text-alert">Coupons apply to Cash on Delivery only. Online payment would be charged without this discount.</p>
                  )}
                  {selectedOption?.coupon && (
                    <p role="status" className={`mt-2 text-xs ${selectedOption.coupon.ok ? "text-gold-deep" : "text-alert"}`}>
                      {selectedOption.coupon.ok ? `Applied: ${selectedOption.coupon.message}` : selectedOption.coupon.message}
                    </p>
                  )}
                  <div className="mt-5 flex justify-between border-t border-onyx/15 pt-5 font-medium">
                    <span>Estimated total</span>
                    <span>{selectedOption ? formatINR(selectedOption.total) : "—"}</span>
                  </div>
                </div>

                <div className="mt-6 border-t border-onyx/15 pt-5">
                  <p className="text-sm font-medium">Payment availability</p>
                  <p className="mt-2 text-sm text-mist">
                    {quote.codAvailable
                      ? "Cash on Delivery is available for this PIN code."
                      : quote.onlinePaymentEnabled
                        ? "Cash on Delivery is not available for this PIN code. Please choose online payment."
                        : "Cash on Delivery is not available for this PIN code, and online payment is coming soon. Please contact JEEVA support."}
                  </p>
                </div>

                {selectedOption && (
                  <div className="mt-6 border-t border-onyx/15 pt-5">
                    <p className="text-sm font-medium">Choose payment method</p>
                    <div className="mt-3 space-y-3">
                      {quote.codAvailable && (
                        <label className="flex cursor-pointer items-center gap-3 border border-onyx/15 p-4 text-sm">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="COD"
                            checked={paymentMethod === "COD"}
                            disabled={checkoutLocked}
                            onChange={() => setPaymentMethod("COD")}
                            className="accent-onyx"
                          />
                          <span>Cash on Delivery</span>
                        </label>
                      )}
                      <label
                        className={`flex items-center gap-3 border border-onyx/15 p-4 text-sm ${quote.onlinePaymentEnabled ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}
                      >
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="ONLINE"
                          checked={paymentMethod === "ONLINE"}
                          disabled={checkoutLocked || !quote.onlinePaymentEnabled}
                          onChange={() => setPaymentMethod("ONLINE")}
                          className="accent-onyx"
                        />
                        <span>
                          Pay online (UPI, cards & net banking)
                        </span>
                        {!quote.onlinePaymentEnabled && (
                          <span className="ml-auto text-[10px] uppercase tracking-luxe text-gold-deep">Coming soon</span>
                        )}
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={placeOrder}
                      disabled={
                        placing ||
                        checkoutLocked ||
                        (paymentMethod === "COD" && !quote.codAvailable) ||
                        (paymentMethod === "ONLINE" && !quote.onlinePaymentEnabled)
                      }
                      className="mt-5 w-full bg-onyx px-6 py-4 text-xs uppercase tracking-luxe text-white transition hover:bg-gold disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {placing
                        ? paymentMethod === "COD" ? "Placing your order..." : "Opening secure payment..."
                        : checkoutLocked
                          ? "Processing..."
                          : paymentMethod === "COD" ? "Place COD order" : "Continue to secure payment"}
                    </button>
                  </div>
                )}

                <ul className="mt-6 grid gap-2 border-t border-onyx/15 pt-5 text-[11px] uppercase tracking-luxe text-mist" aria-label="Why shop with JEEVA">
                  <li>Secure checkout</li>
                  <li>Cash on Delivery where available</li>
                  <li>Easy order tracking</li>
                </ul>
                <p className="mt-6 text-xs leading-5 text-mist">
                  This is a delivery quote, not an order confirmation. Your order will only
                  be created after the next checkout step.
                </p>
              </>
            )}

            <Link href="/cart" className="mt-7 block text-center text-xs uppercase tracking-luxe text-mist underline underline-offset-4 hover:text-onyx">
              Return to bag
            </Link>
          </aside>
        </div>
      </Container>
    </main>
  );
}





