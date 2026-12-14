import { db } from "@/lib/db";
import { shiprocketRaw } from "@/lib/shiprocket";
import { providerErrorMessage } from "@/lib/fulfilment/shiprocket-payload";

export type NdrAction = "re-attempt" | "return";

/**
 * Submit an NDR (non-delivery report) action to Shiprocket for a parcel in NDR.
 * Only a provider-accepted request is recorded. The parcel status itself
 * changes only when the courier's tracking confirms it (webhook/sync).
 */
export async function submitNdrAction(input: {
  shipmentId: string;
  actorId: string;
  action: NdrAction;
  comment: string;
  phone?: string;
  address1?: string;
  address2?: string;
}): Promise<{ ok: boolean; message: string }> {
  const shipment = await db.shipment.findUnique({ where: { id: input.shipmentId } });
  if (!shipment?.trackingNumber) return { ok: false, message: "No AWB on this parcel." };
  if (shipment.status !== "NDR") return { ok: false, message: "NDR actions are only possible while the parcel is in NDR." };

  const body: Record<string, unknown> = { action: input.action, comments: input.comment.slice(0, 250) };
  if (input.action === "re-attempt") {
    if (input.phone) body.phone = input.phone.replace(/\D/g, "").slice(-10);
    if (input.address1) body.address1 = input.address1.slice(0, 200);
    if (input.address2) body.address2 = input.address2.slice(0, 200);
  }

  const res = await shiprocketRaw(`/ndr/${encodeURIComponent(shipment.trackingNumber)}/action`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    return {
      ok: false,
      message: res.uncertain
        ? "Shiprocket did not respond. Check the NDR panel in Shiprocket before retrying."
        : providerErrorMessage(res.data, `Shiprocket rejected the NDR action (HTTP ${res.status}).`),
    };
  }

  await db.$transaction([
    db.shipmentEvent.create({
      data: {
        shipmentId: shipment.id,
        status: "NDR",
        note: `NDR action "${input.action}" accepted by Shiprocket: ${input.comment}`.slice(0, 500),
        occurredAt: new Date(),
        source: "admin",
      },
    }),
    db.auditLog.create({
      data: {
        actorId: input.actorId,
        action: "SHIPROCKET_NDR_ACTION",
        entity: "Shipment",
        entityId: shipment.id,
        after: { action: input.action, comment: input.comment, phoneUpdated: Boolean(input.phone), addressUpdated: Boolean(input.address1) },
      },
    }),
  ]);
  return {
    ok: true,
    message:
      input.action === "re-attempt"
        ? "Re-attempt requested. Status will update when the courier confirms."
        : "Return to origin requested. Status will update when the courier confirms.",
  };
}
