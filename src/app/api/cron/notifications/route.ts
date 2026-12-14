import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { secretsMatch } from "@/lib/request-origin";
import type { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) { return NextResponse.json({ error: message }, { status }); }
function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return "91" + digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  throw new Error("Invalid WhatsApp recipient number.");
}
async function sendEmail(to: string, subject: string, body: string) {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!key || !from) throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text: body }),
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("EMAIL_SEND_FAILED_" + response.status);
}
async function sendWhatsApp(to: string, body: string) {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const version = process.env.WHATSAPP_API_VERSION?.trim() || "v21.0";
  if (!token || !phoneId) throw new Error("WHATSAPP_PROVIDER_NOT_CONFIGURED");
  const response = await fetch("https://graph.facebook.com/" + version + "/" + encodeURIComponent(phoneId) + "/messages", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: normalizePhone(to), type: "text", text: { preview_url: false, body: body.slice(0, 4000) } }),
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("WHATSAPP_SEND_FAILED_" + response.status);
}
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || request.headers.get("x-cron-secret");
  if (!secret || !secretsMatch(provided, secret)) return fail("Cron authentication required.", 401);
  const stockAlerts = await db.stockAlert.findMany({
    where: { notifiedAt: null, variant: { stock: { gt: 0 }, isActive: true, product: { status: "ACTIVE", deletedAt: null } } },
    include: { variant: { include: { product: { select: { title: true, slug: true } } } } },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  let stockAlertsQueued = 0;
  for (const alert of stockAlerts) {
    await db.$transaction(async (tx) => {
      const claimed = await tx.stockAlert.updateMany({ where: { id: alert.id, notifiedAt: null }, data: { notifiedAt: new Date() } });
      if (claimed.count !== 1) return;
      const productUrl = (process.env.APP_URL || "").replace(/\/$/, "") + "/products/" + alert.variant.product.slug;
      const body = alert.variant.product.title + " is back in stock. Shop now: " + productUrl;
      const notifications: Prisma.NotificationCreateManyInput[] = [{
        audience: "USER", userId: alert.userId, channel: "EMAIL" as const, type: "BACK_IN_STOCK",
        title: "JEEVA · Back in stock", body, recipient: alert.email, status: "PENDING" as const,
        dedupeKey: "stock-alert-" + alert.id + "-email",
      }];
      if (alert.whatsappOptIn && alert.phone) notifications.push({
        audience: "USER", userId: alert.userId, channel: "WHATSAPP" as const, type: "BACK_IN_STOCK",
        title: "JEEVA · Back in stock", body, recipient: alert.phone, status: "PENDING" as const,
        dedupeKey: "stock-alert-" + alert.id + "-whatsapp",
      });
      await tx.notification.createMany({ data: notifications, skipDuplicates: true });
      stockAlertsQueued++;
    });
  }

  const pending = await db.notification.findMany({
    where: { channel: { in: ["EMAIL", "WHATSAPP"] }, status: { in: ["PENDING", "FAILED"] }, attempts: { lt: 5 }, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] },
    orderBy: { createdAt: "asc" }, take: 20,
  });
  let sent = 0, failed = 0, skipped = 0;
  for (const item of pending) {
    const claimed = await db.notification.updateMany({
      where: { id: item.id, status: item.status, attempts: item.attempts },
      data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + 15 * 60 * 1000) },
    });
    if (claimed.count !== 1) continue;
    if ((item.channel === "EMAIL" && (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)) ||
        (item.channel === "WHATSAPP" && (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_PHONE_NUMBER_ID))) {
      await db.notification.update({ where: { id: item.id }, data: { status: "SKIPPED", lastError: "Provider credentials are not configured.", nextAttemptAt: null } });
      skipped++;
      continue;
    }
    try {
      if (!item.recipient) throw new Error("Notification recipient is missing.");
      if (item.channel === "EMAIL") await sendEmail(item.recipient, item.title, item.body);
      else await sendWhatsApp(item.recipient, item.body);
      await db.notification.update({ where: { id: item.id }, data: { status: "SENT", sentAt: new Date(), lastError: null, nextAttemptAt: null } });
      sent++;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Notification delivery failed.";
      const attempts = item.attempts + 1;
      await db.notification.update({ where: { id: item.id }, data: { status: "FAILED", lastError: message.slice(0, 500), nextAttemptAt: attempts >= 5 ? null : new Date(Date.now() + Math.min(60, 2 ** attempts) * 60 * 1000) } });
      failed++;
    }
  }
  return NextResponse.json({ success: true, processed: sent + failed + skipped, sent, failed, skipped, stockAlertsQueued });
}
