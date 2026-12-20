import { db } from "@/lib/db";

const RESEND_ENDPOINT = "https://api.resend.com/emails";

function requiredEmailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    throw new Error("Email delivery is not configured. Add RESEND_API_KEY and EMAIL_FROM to .env.local (or .env), then restart the dev server.");
  }
  return { apiKey, from };
}

export async function sendCustomerVerificationEmail(to: string, code: string) {
  const { apiKey, from } = requiredEmailConfig();
  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Your JEEVA email verification code",
      text: `Your JEEVA verification code is ${code}. It expires in 10 minutes. If you did not create a JEEVA account, you can ignore this email.`,
      html: `<div style="margin:0;padding:36px 16px;background:#f7f5f0;font-family:Arial,sans-serif;color:#171717"><div style="max-width:480px;margin:auto;padding:36px;background:#fff;border:1px solid #e8e3d9"><p style="letter-spacing:5px;font-size:22px;font-weight:700;text-align:center;margin:0 0 28px">JEEVA</p><h1 style="font-size:21px;text-align:center;font-weight:500">Verify your email</h1><p style="text-align:center;color:#666;line-height:1.6">Use this one-time code to finish creating your account.</p><div style="margin:28px 0;padding:18px;background:#f7f5f0;text-align:center;font-size:32px;letter-spacing:9px;font-weight:700">${code}</div><p style="text-align:center;color:#666;font-size:13px">This code expires in 10 minutes.</p><p style="text-align:center;color:#999;font-size:12px;margin-top:28px">If you did not request this code, ignore this email.</p></div></div>`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    let providerMessage = "";
    try {
      const payload = await response.json() as { message?: string; error?: string };
      providerMessage = payload.message || payload.error || "";
    } catch {
      // Keep a safe, actionable error when the provider response is not JSON.
    }
    throw new Error(`Email provider rejected the message (HTTP ${response.status})${providerMessage ? `: ${providerMessage.slice(0, 180)}` : ""}.`);
  }

  const result = await response.json().catch(() => ({})) as { id?: string };
  if (!result.id) throw new Error("Email provider did not confirm acceptance of the verification email.");
  return { providerMessageId: result.id };
}

export async function sendCodConfirmationEmail(to: string, code: string, orderNumber: string) {
  const { apiKey, from } = requiredEmailConfig();
  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject: `Confirm your JEEVA order ${orderNumber}`,
      text: `Your JEEVA order ${orderNumber} needs confirmation. Enter this code to confirm: ${code}. It expires in 10 minutes. If you did not place this order, ignore this email.`,
      html: `<div style="margin:0;padding:36px 16px;background:#f7f5f0;font-family:Arial,sans-serif;color:#171717"><div style="max-width:480px;margin:auto;padding:36px;background:#fff;border:1px solid #e8e3d9"><p style="letter-spacing:5px;font-size:22px;font-weight:700;text-align:center;margin:0 0 28px">JEEVA</p><h1 style="font-size:21px;text-align:center;font-weight:500">Confirm your order ${orderNumber}</h1><p style="text-align:center;color:#666;line-height:1.6">Enter this code on the order page to confirm your Cash on Delivery order.</p><div style="margin:28px 0;padding:18px;background:#f7f5f0;text-align:center;font-size:32px;letter-spacing:9px;font-weight:700">${code}</div><p style="text-align:center;color:#666;font-size:13px">This code expires in 10 minutes.</p></div></div>`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`Email provider rejected the COD confirmation email (HTTP ${response.status}).`);
  }
  const result = await response.json().catch(() => ({})) as { id?: string };
  if (!result.id) throw new Error("Email provider did not confirm acceptance of the COD confirmation email.");
  return { providerMessageId: result.id };
}

/**
 * Sends an owner-only copy of a customer OTP with the customer's name and phone.
 * Enabled only when OTP_COPY_EMAIL is set in .env. Never blocks the customer's own flow.
 */
export async function sendOtpOwnerCopy(input: { purpose: string; email: string; code: string; orderNumber?: string | null }) {
  const to = process.env.OTP_COPY_EMAIL?.trim();
  if (!to) return;
  try {
    const { apiKey, from } = requiredEmailConfig();
    const email = input.email.toLowerCase();
    let name: string | null = null;
    let phone: string | null = null;
    const user = await db.user.findUnique({ where: { email }, select: { name: true, phone: true } }).catch(() => null);
    if (user) { name = user.name; phone = user.phone; }
    if (input.orderNumber) {
      const order = await db.order.findUnique({ where: { orderNumber: input.orderNumber }, select: { phone: true, shippingAddress: true } }).catch(() => null);
      if (order) {
        phone = phone || order.phone;
        name = name || ((order.shippingAddress as { name?: string } | null)?.name ?? null);
      }
    }
    const lines = [
      `Purpose: ${input.purpose}`,
      `Customer name: ${name || "-"}`,
      `Customer email: ${email}`,
      `Customer phone: ${phone || "-"}`,
      ...(input.orderNumber ? [`Order: ${input.orderNumber}`] : []),
      `OTP code: ${input.code}`,
      `Time (IST): ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`,
      "The code expires in 10 minutes.",
    ];
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: `[JEEVA OTP copy] ${input.purpose} - ${email}`, text: lines.join("\n") }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) console.error("OTP owner copy rejected (HTTP " + response.status + ")");
  } catch (error) {
    console.error("OTP owner copy failed:", error instanceof Error ? error.message : "unknown error");
  }
}
