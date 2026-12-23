import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { secretsMatch } from "@/lib/request-origin";
import { recordCronRun } from "@/lib/cron-heartbeat";
import type { Prisma } from "@prisma/client";
import { CLAIM_LEASE_MINUTES, MAX_NOTIFICATION_ATTEMPTS, failureUpdate, readyChannels } from "@/lib/notifications/delivery-policy";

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
// Business-initiated WhatsApp messages must use an approved template (outside the 24h customer window).
const WHATSAPP_TEMPLATES: Record<string, string> = { ORDER_CANCELLED: "order_cancelled", ORDER_CONFIRMED: "order_confirmed", ORDER_SHIPPED: "order_shipped" };
async function sendWhatsApp(to: string, body: string, template?: { name: string; params: string[] }) {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const version = process.env.WHATSAPP_API_VERSION?.trim() || "v21.0";
  if (!token || !phoneId) throw new Error("WHATSAPP_PROVIDER_NOT_CONFIGURED");
  const message = template
    ? { type: "template", template: { name: template.name, language: { code: "en_US" }, components: [{ type: "body", parameters: template.params.map((text) => ({ type: "text", text: text.slice(0, 200) })) }] } }
    : { type: "text", text: { preview_url: false, body: body.slice(0, 4000) } };
  const response = await fetch("https://graph.facebook.com/" + version + "/" + encodeURIComponent(phoneId) + "/messages", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: normalizePhone(to), ...message }),
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("WHATSAPP_SEND_FAILED_" + response.status);
}
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || request.headers.get("x-cron-secret");
  if (!secret || !secretsMatch(provided, secret)) return fail("Cron authentication required.", 401);
  await recordCronRun("notifications");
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

  const channels = readyChannels(process.env);
  // Rows whose attempts ran out while still PENDING (e.g. a crash after claiming) become visible dead letters.
  await db.notification.updateMany({
    where: { channel: { in: ["EMAIL", "WHATSAPP"] }, status: "PENDING", attempts: { gte: MAX_NOTIFICATION_ATTEMPTS } },
    data: { status: "FAILED", lastError: "Delivery attempts exhausted.", nextAttemptAt: null },
  });
  // Rows for a channel without credentials are not touched: they stay PENDING until the provider is set up.
  const pending = channels.length === 0 ? [] : await db.notification.findMany({
    where: { channel: { in: channels }, status: { in: ["PENDING", "FAILED"] }, attempts: { lt: MAX_NOTIFICATION_ATTEMPTS }, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] },
    orderBy: { createdAt: "asc" }, take: 20,
  });
  let sent = 0, failed = 0;
  for (const item of pending) {
    const claimed = await db.notification.updateMany({
      where: { id: item.id, status: item.status, attempts: item.attempts },
      data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + CLAIM_LEASE_MINUTES * 60 * 1000) },
    });
    if (claimed.count !== 1) continue;
    try {
      if (!item.recipient) throw new Error("Notification recipient is missing.");
      if (item.channel === "EMAIL") await sendEmail(item.recipient, item.title, item.body);
      else {
        const templateName = WHATSAPP_TEMPLATES[item.type];
        const data = (item.data ?? {}) as { customerName?: string; orderNumber?: string; courier?: string; trackingNumber?: string };
        const name = data.customerName || "Customer";
        const params = item.type === "ORDER_SHIPPED"
          ? [name, data.orderNumber || "", data.courier || "", data.trackingNumber || ""]
          : [name, data.orderNumber || ""];
        await sendWhatsApp(item.recipient, item.body, templateName ? { name: templateName, params } : undefined);
      }
      await db.notification.update({ where: { id: item.id }, data: { status: "SENT", sentAt: new Date(), lastError: null, nextAttemptAt: null } });
      sent++;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Notification delivery failed.";
      await db.notification.update({ where: { id: item.id }, data: failureUpdate(item.attempts + 1, message, new Date()) });
      failed++;
    }
  }
  return NextResponse.json({ success: true, processed: sent + failed, sent, failed, stockAlertsQueued, channelsReady: channels });
}
