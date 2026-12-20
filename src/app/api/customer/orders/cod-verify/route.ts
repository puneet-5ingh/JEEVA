import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { sendCodConfirmationEmail, sendOtpOwnerCopy } from "@/lib/customer-verification-email";
import { isSameOriginRequest } from "@/lib/request-origin";
import {
  COD_OTP_MAX_ATTEMPTS, COD_OTP_TTL_MINUTES, COD_RESEND_COOLDOWN_MS, COD_RESEND_HOURLY_LIMIT,
  codIdentifier, codOtpMatches, generateCodOtp, hashCodOtp,
} from "@/lib/cod/verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  orderNumber: z.string().trim().min(3).max(40),
  email: z.string().trim().email().max(254),
  action: z.enum(["verify", "resend"]),
  code: z.string().regex(/^\d{6}$/).optional(),
});

// Same message for unknown order and wrong email, so the endpoint cannot be used to probe orders.
const NOT_FOUND = "We could not find an order awaiting confirmation with these details.";

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status });
}

/** Confirms a high-value or risky COD order with the code emailed to the buyer. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return json({ error: "Cross-origin request rejected." }, 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Enter a valid order number, email and six-digit code." }, 400);

  const { orderNumber, action } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const order = await db.order.findFirst({
    where: { orderNumber, email, isDemo: false },
    select: { id: true, orderNumber: true, status: true, codVerificationRequired: true, codVerifiedAt: true },
  });
  if (!order || !order.codVerificationRequired) return json({ error: NOT_FOUND }, 404);
  if (order.codVerifiedAt) return json({ ok: true, verified: true, message: "This order is already confirmed." });
  if (order.status !== "ORDER_PLACED" && order.status !== "PENDING_CONFIRMATION") {
    return json({ error: "This order is no longer awaiting confirmation." }, 409);
  }

  const identifier = codIdentifier(order.id);

  if (action === "resend") {
    const latest = await db.otpCode.findFirst({
      where: { identifier, purpose: "COD_VERIFY" }, orderBy: { createdAt: "desc" }, select: { createdAt: true },
    });
    const sentLastHour = await db.otpCode.count({
      where: { identifier, purpose: "COD_VERIFY", createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
    });
    if (sentLastHour >= COD_RESEND_HOURLY_LIMIT || (latest && Date.now() - latest.createdAt.getTime() < COD_RESEND_COOLDOWN_MS)) {
      return json({ error: "Please wait a little before requesting another code." }, 429);
    }
    const code = generateCodOtp();
    try {
      await sendCodConfirmationEmail(email, code, order.orderNumber);
      await sendOtpOwnerCopy({ purpose: "COD order confirmation (resend)", email, code, orderNumber: order.orderNumber });
    } catch (error) {
      console.error("COD confirmation resend failed:", error instanceof Error ? error.message : "unknown error");
      return json({ error: "We could not send the code right now. Please try again shortly." }, 503);
    }
    await db.otpCode.create({
      data: { identifier, codeHash: hashCodOtp(code), purpose: "COD_VERIFY", expiresAt: new Date(Date.now() + COD_OTP_TTL_MINUTES * 60 * 1000) },
    });
    return json({ ok: true, message: "A new code has been sent to your email." });
  }

  if (!parsed.data.code) return json({ error: "Enter the six-digit code from your email." }, 400);
  const otp = await db.otpCode.findFirst({
    where: { identifier, purpose: "COD_VERIFY", consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: COD_OTP_MAX_ATTEMPTS } },
    orderBy: { createdAt: "desc" },
  });
  if (!otp) return json({ error: "The code has expired or too many attempts were made. Request a new code." }, 400);
  if (!codOtpMatches(parsed.data.code, otp.codeHash)) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return json({ error: "Incorrect code. Check your email and try again." }, 400);
  }

  try {
    await db.$transaction(async (tx) => {
      const consumed = await tx.otpCode.updateMany({ where: { id: otp.id, consumedAt: null }, data: { consumedAt: new Date() } });
      if (consumed.count !== 1) throw new Error("CODE_ALREADY_USED");
      await tx.order.updateMany({ where: { id: order.id, codVerifiedAt: null }, data: { codVerifiedAt: new Date() } });
      await tx.auditLog.create({
        data: { actorId: null, action: "COD_ORDER_VERIFIED", entity: "Order", entityId: order.id, after: { orderNumber: order.orderNumber, method: "email-code" } },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "CODE_ALREADY_USED") {
      return json({ error: "This code was already used. Request a new code if you still need one." }, 409);
    }
    throw error;
  }
  return json({ ok: true, verified: true, message: "Thank you. Your order is confirmed and will be processed." });
}
