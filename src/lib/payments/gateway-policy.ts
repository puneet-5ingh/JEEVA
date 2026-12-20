import { z } from "zod";
import type { OnlineGatewayId } from "@/lib/payments/types";

/**
 * Gateway switching policy (pure + injectable DB client, so it is unit-tested
 * without a database). Used by PUT /api/admin/payment-gateway.
 */
export const switchSchema = z.object({
  // A single value: exactly one gateway (or none) can ever be active.
  activeGateway: z.enum(["RAZORPAY"]).nullable(),
  confirm: z.literal(true),
  note: z.string().trim().max(300).optional(),
}).strict();

export type SwitchActor = { id: string; role: string; isOwner: boolean } | null;

type SettingRow = { activeGateway: string | null } | null;
export type GatewaySwitchClient = {
  $transaction<T>(fn: (tx: GatewaySwitchTx) => Promise<T>, options?: unknown): Promise<T>;
};
export type GatewaySwitchTx = {
  paymentGatewaySetting: {
    findUnique(args: { where: { id: string } }): Promise<SettingRow>;
    upsert(args: { where: { id: string }; create: { id: string; activeGateway: OnlineGatewayId | null; updatedById: string }; update: { activeGateway: OnlineGatewayId | null; updatedById: string } }): Promise<unknown>;
  };
  auditLog: {
    create(args: { data: { actorId: string; action: string; entity: string; entityId: string; before: object; after: object; ip: string | null } }): Promise<unknown>;
  };
};

export type SwitchResult =
  | { ok: true; previous: OnlineGatewayId | null; next: OnlineGatewayId | null }
  | { ok: false; status: number; error: string };

export async function performGatewaySwitch(input: {
  actor: SwitchActor;
  body: unknown;
  ip: string | null;
  readiness: (id: OnlineGatewayId) => { ready: boolean; configured: boolean; label: string; missing: string[] };
  legacyDefault: OnlineGatewayId | null;
  client: GatewaySwitchClient;
}): Promise<SwitchResult> {
  // Only the 2FA-verified owner. Staff (role ADMIN) never switch, whatever their permissions.
  if (!input.actor || input.actor.role !== "SUPER_ADMIN" || !input.actor.isOwner) {
    return { ok: false, status: 403, error: "Only the Super Admin can change the active payment gateway." };
  }
  const parsed = switchSchema.safeParse(input.body);
  if (!parsed.success) return { ok: false, status: 400, error: "Choose one gateway and confirm the change." };
  const next = parsed.data.activeGateway;

  if (next) {
    const r = input.readiness(next);
    if (!r.ready) {
      return {
        ok: false,
        status: 409,
        error: r.configured
          ? `${r.label} is configured but its launch flag (RAZORPAY_ENABLED) is not "true" on the server.`
          : `${r.label} is not configured. Missing: ${r.missing.join(", ")}.`,
      };
    }
  }

  const actorId = input.actor.id;
  const previous = await input.client.$transaction(async (tx) => {
    const row = await tx.paymentGatewaySetting.findUnique({ where: { id: "default" } });
    const prev = row
      ? (row.activeGateway === "RAZORPAY" ? row.activeGateway : null)
      : input.legacyDefault;
    await tx.paymentGatewaySetting.upsert({
      where: { id: "default" },
      create: { id: "default", activeGateway: next, updatedById: actorId },
      update: { activeGateway: next, updatedById: actorId },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "PAYMENT_GATEWAY_SWITCHED",
        entity: "PaymentGatewaySetting",
        entityId: "default",
        before: { activeGateway: prev },
        after: { activeGateway: next, note: parsed.data.note ?? null },
        ip: input.ip,
      },
    });
    return prev;
  }, { isolationLevel: "Serializable" });

  return { ok: true, previous, next };
}
