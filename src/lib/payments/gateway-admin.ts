import { db } from "@/lib/db";
import { allReadiness, getStoredActiveGateway } from "@/lib/payments/gateway-service";
import { GATEWAY_LABEL, type GatewayReadiness, type OnlineGatewayId } from "@/lib/payments/types";

export type GatewayCard = GatewayReadiness & {
  active: boolean;
  lastSuccessAt: string | null;
  capturedCount: number;
  webhookConfigured: boolean;
  webhookUrl: string | null;
};

export type GatewayAuditEntry = {
  id: string;
  at: string;
  actor: string;
  from: string;
  to: string;
  note: string | null;
};

export type GatewayOverview = {
  active: OnlineGatewayId | null;
  savedExplicitly: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  cards: GatewayCard[];
  audit: GatewayAuditEntry[];
};

/** Read model for Settings → Payment gateway. Contains no secret values. */
export async function loadGatewayOverview(): Promise<GatewayOverview> {
  const [setting, active, lastSuccess, capturedCounts, audit] = await Promise.all([
    db.paymentGatewaySetting.findUnique({ where: { id: "default" } }),
    getStoredActiveGateway(),
    Promise.all((["RAZORPAY"] as const).map((provider) =>
      db.payment.findFirst({ where: { provider, status: { in: ["CAPTURED", "PARTIALLY_REFUNDED", "REFUNDED"] } }, orderBy: { capturedAt: "desc" }, select: { capturedAt: true } }),
    )),
    db.payment.groupBy({ by: ["provider"], where: { provider: "RAZORPAY", status: { in: ["CAPTURED", "PARTIALLY_REFUNDED", "REFUNDED"] } }, _count: { _all: true } }),
    db.auditLog.findMany({
      where: { entity: "PaymentGatewaySetting" },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { actor: { select: { email: true, name: true } } },
    }),
  ]);

  const updatedBy = setting?.updatedById
    ? await db.user.findUnique({ where: { id: setting.updatedById }, select: { email: true, name: true } })
    : null;

  const cards: GatewayCard[] = allReadiness().map((r, index) => ({
    ...r,
    active: active === r.id,
    lastSuccessAt: lastSuccess[index]?.capturedAt?.toISOString() ?? null,
    capturedCount: capturedCounts.find((c) => c.provider === r.id)?._count._all ?? 0,
    webhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim()),
    webhookUrl: null,
  }));

  return {
    active,
    savedExplicitly: Boolean(setting),
    updatedAt: setting?.updatedAt.toISOString() ?? null,
    updatedBy: updatedBy ? updatedBy.name || updatedBy.email : null,
    cards,
    audit: audit.map((row) => {
      const before = (row.before ?? {}) as { activeGateway?: string | null };
      const after = (row.after ?? {}) as { activeGateway?: string | null; note?: string | null };
      const name = (v?: string | null) => (v === "RAZORPAY" ? GATEWAY_LABEL[v] : "Online payments off");
      return {
        id: row.id,
        at: row.createdAt.toISOString(),
        actor: row.actor?.name || row.actor?.email || "Unknown",
        from: name(before.activeGateway),
        to: name(after.activeGateway),
        note: after.note ?? null,
      };
    }),
  };
}
