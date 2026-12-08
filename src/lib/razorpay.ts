import { createHmac, timingSafeEqual } from "node:crypto";

const RAZORPAY_API_URL = "https://api.razorpay.com/v1";

export type RazorpayOrder = {
  id: string;
  entity: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
  created_at: number;
};

export type RazorpayPayment = {
  id: string;
  entity: string;
  amount: number;
  currency: string;
  status: string;
  order_id: string;
  method?: string;
  captured: boolean;
  amount_refunded?: number;
  created_at: number;
};

function getCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) {
    throw new Error("RAZORPAY_NOT_CONFIGURED");
  }

  return { keyId, keySecret };
}

function safeEqualHex(expectedHex: string, receivedHex: string) {
  if (
    !/^[a-f0-9]{64}$/i.test(expectedHex) ||
    !/^[a-f0-9]{64}$/i.test(receivedHex)
  ) {
    return false;
  }

  const expected = Buffer.from(expectedHex, "hex");
  const received = Buffer.from(receivedHex, "hex");

  return (
    expected.length === received.length &&
    timingSafeEqual(expected, received)
  );
}

export async function createRazorpayOrder(input: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrder> {
  if (
    !Number.isSafeInteger(input.amountPaise) ||
    input.amountPaise <= 0
  ) {
    throw new Error("INVALID_RAZORPAY_AMOUNT");
  }

  if (!input.receipt || input.receipt.length > 40) {
    throw new Error("INVALID_RAZORPAY_RECEIPT");
  }

  const { keyId, keySecret } = getCredentials();

  const response = await fetch(`${RAZORPAY_API_URL}/orders`, {
    method: "POST",
    headers: {
      Authorization:
        `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: "INR",
      receipt: input.receipt,
      notes: input.notes ?? {},
    }),
    cache: "no-store",
  });

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok || !data || typeof data !== "object") {
    throw new Error("RAZORPAY_ORDER_CREATION_FAILED");
  }

  const order = data as Partial<RazorpayOrder>;

  if (
    typeof order.id !== "string" ||
    order.amount !== input.amountPaise ||
    order.currency !== "INR"
  ) {
    throw new Error("INVALID_RAZORPAY_RESPONSE");
  }

  return order as RazorpayOrder;
}

export function verifyRazorpayPaymentSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const { keySecret } = getCredentials();

  if (!input.orderId || !input.paymentId) {
    return false;
  }

  const expected = createHmac("sha256", keySecret)
    .update(`${input.orderId}|${input.paymentId}`)
    .digest("hex");

  return safeEqualHex(expected, input.signature);
}

export function verifyRazorpayWebhookSignature(input: {
  rawBody: string;
  signature: string;
}): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();

  if (!secret) {
    throw new Error("RAZORPAY_WEBHOOK_NOT_CONFIGURED");
  }

  const expected = createHmac("sha256", secret)
    .update(input.rawBody)
    .digest("hex");

  return safeEqualHex(expected, input.signature);
}

export async function fetchRazorpayPayment(
  paymentId: string,
): Promise<RazorpayPayment> {
  if (!paymentId || paymentId.length > 100) {
    throw new Error("INVALID_RAZORPAY_PAYMENT_ID");
  }

  const { keyId, keySecret } = getCredentials();

  const response = await fetch(
    `${RAZORPAY_API_URL}/payments/${encodeURIComponent(paymentId)}`,
    {
      method: "GET",
      headers: {
        Authorization:
          `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      },
      cache: "no-store",
    },
  );

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok || !data || typeof data !== "object") {
    throw new Error("RAZORPAY_PAYMENT_LOOKUP_FAILED");
  }

  const payment = data as Partial<RazorpayPayment>;

  if (
    payment.id !== paymentId ||
    typeof payment.order_id !== "string" ||
    typeof payment.amount !== "number" ||
    typeof payment.currency !== "string" ||
    typeof payment.status !== "string"
  ) {
    throw new Error("INVALID_RAZORPAY_PAYMENT_RESPONSE");
  }

  return payment as RazorpayPayment;
}
