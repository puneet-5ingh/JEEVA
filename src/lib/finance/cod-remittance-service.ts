import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { toPaise } from "@/lib/money";
import { allocateParcelMoney } from "@/lib/fulfilment/shiprocket-payload";
import { checkRemittance } from "@/lib/finance/cod-remittance";

export type UnremittedParcel = {
  shipmentId: string;
  orderId: string;
  orderNumber: string;
  awb: string | null;
  courier: string | null;
  deliveredAt: string | null;
  expectedPaise: number;
};

type OrderForCod = {
  id: string;
  shippingTotal: Prisma.Decimal;
  codFee: Prisma.Decimal;
  discountTotal: Prisma.Decimal;
  grandTotal: Prisma.Decimal;
  shipments: {
    id: string;
    status: string;
    parcelValue: Prisma.Decimal | null;
    items: { quantity: number; orderItem: { unitPrice: Prisma.Decimal } }[];
  }[];
};

/** COD due per parcel: the value fixed at booking, else the exact allocation of the order total. */
export function expectedCodByParcel(order: OrderForCod): Map<string, number> {
  const parcels = order.shipments.filter((s) => s.status !== "CANCELLED");
  const allocation = allocateParcelMoney({
    parcelSubtotalsPaise: parcels.map((p) => p.items.reduce((sum, i) => sum + toPaise(i.orderItem.unitPrice) * i.quantity, 0)),
    orderChargesPaise: toPaise(order.shippingTotal) + toPaise(order.codFee),
    orderDiscountPaise: toPaise(order.discountTotal),
  });
  const map = new Map<string, number>();
  parcels.forEach((parcel, index) => {
    map.set(parcel.id, parcel.parcelValue !== null ? toPaise(parcel.parcelValue) : allocation[index]?.totalPaise ?? 0);
  });
  return map;
}

const orderCodInclude = {
  shipments: {
    select: {
      id: true, status: true, parcelValue: true, trackingNumber: true, courier: true, deliveredAt: true,
      codRemittanceLine: { select: { id: true } },
      items: { select: { quantity: true, orderItem: { select: { unitPrice: true } } } },
    },
    orderBy: { createdAt: "asc" as const },
  },
} satisfies Prisma.OrderInclude;

/** Delivered COD parcels whose courier remittance has not been recorded yet. */
export async function listUnremittedCodParcels(limit = 200): Promise<UnremittedParcel[]> {
  const orders = await db.order.findMany({
    where: {
      isDemo: false,
      payments: { some: { provider: "COD", status: "COD_PENDING" } },
      shipments: { some: { status: "DELIVERED", codRemittanceLine: null } },
    },
    select: {
      id: true, orderNumber: true, shippingTotal: true, codFee: true, discountTotal: true, grandTotal: true,
      ...orderCodInclude,
    },
    orderBy: { placedAt: "asc" },
    take: limit,
  });
  const rows: UnremittedParcel[] = [];
  for (const order of orders) {
    let expected: Map<string, number>;
    try {
      expected = expectedCodByParcel(order);
    } catch {
      continue; // Inconsistent order totals: surfaced on the order page instead.
    }
    for (const parcel of order.shipments) {
      if (parcel.status !== "DELIVERED" || parcel.codRemittanceLine) continue;
      rows.push({
        shipmentId: parcel.id,
        orderId: order.id,
        orderNumber: order.orderNumber,
        awb: parcel.trackingNumber,
        courier: parcel.courier,
        deliveredAt: parcel.deliveredAt?.toISOString() ?? null,
        expectedPaise: expected.get(parcel.id) ?? 0,
      });
    }
  }
  return rows;
}

export type RecordRemittanceInput = {
  actorId: string;
  reference: string;
  remittedAt: Date;
  bankCreditPaise: number;
  evidenceNote: string;
  lines: { shipmentId: string; collectedPaise: number; deductionPaise: number; note?: string }[];
};

/**
 * Record one courier COD remittance batch, backed by a bank/UTR reference.
 * Expected amounts are recomputed on the server (never trusted from the browser).
 * A COD payment becomes COD_COLLECTED only when every delivered, non-cancelled
 * parcel of that order is remitted, every parcel is delivered, and the full
 * amount due was collected. Shortfalls stay COD_PENDING for owner follow-up.
 */
export async function recordCodRemittance(input: RecordRemittanceInput) {
  return db.$transaction(
    async (tx) => {
      const shipments = await tx.shipment.findMany({
        where: { id: { in: input.lines.map((l) => l.shipmentId) } },
        select: {
          id: true, status: true, orderId: true, codRemittanceLine: { select: { id: true } },
          order: {
            select: {
              id: true, orderNumber: true, isDemo: true, shippingTotal: true, codFee: true, discountTotal: true, grandTotal: true,
              payments: { select: { id: true, provider: true, status: true, amount: true } },
              ...orderCodInclude,
            },
          },
        },
      });
      if (shipments.length !== input.lines.length) throw new Error("A selected parcel no longer exists.");

      const prepared = input.lines.map((line) => {
        const shipment = shipments.find((s) => s.id === line.shipmentId)!;
        if (shipment.order.isDemo) throw new Error(`Order ${shipment.order.orderNumber} is a demo order.`);
        if (shipment.status !== "DELIVERED") throw new Error(`A parcel of ${shipment.order.orderNumber} is not delivered.`);
        if (shipment.codRemittanceLine) throw new Error(`A parcel of ${shipment.order.orderNumber} was already remitted.`);
        const cod = shipment.order.payments.find((p) => p.provider === "COD");
        if (!cod) throw new Error(`Order ${shipment.order.orderNumber} is not a COD order.`);
        if (cod.status !== "COD_PENDING") throw new Error(`Order ${shipment.order.orderNumber}'s COD payment is ${cod.status.replaceAll("_", " ").toLowerCase()}, not pending.`);
        const expected = expectedCodByParcel(shipment.order).get(shipment.id);
        if (expected === undefined) throw new Error(`Cannot determine COD due for ${shipment.order.orderNumber}.`);
        return { shipment, line, expected };
      });

      const check = checkRemittance(
        prepared.map((p) => ({ shipmentId: p.shipment.id, expectedPaise: p.expected, collectedPaise: p.line.collectedPaise, deductionPaise: p.line.deductionPaise })),
        input.bankCreditPaise,
      );
      if (!check.ok) throw new Error(check.error);

      const rupees = (paise: number) => new Prisma.Decimal(paise).div(100);
      let remittance;
      try {
        remittance = await tx.codRemittance.create({
          data: {
            reference: input.reference,
            remittedAt: input.remittedAt,
            collectedTotal: rupees(check.collectedTotalPaise),
            deductionTotal: rupees(check.deductionTotalPaise),
            netAmount: rupees(check.netPaise),
            evidenceNote: input.evidenceNote,
            createdById: input.actorId,
            lines: {
              create: prepared.map((p) => ({
                shipmentId: p.shipment.id,
                orderId: p.shipment.orderId,
                expectedAmount: rupees(p.expected),
                collectedAmount: rupees(p.line.collectedPaise),
                deduction: rupees(p.line.deductionPaise),
                note: p.line.note?.slice(0, 300) || null,
              })),
            },
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new Error("This UTR/reference or one of these parcels has already been recorded.");
        }
        throw error;
      }

      // Settle each affected order's COD payment only when fully remitted and fully collected.
      const settled: string[] = [];
      const shortfalls: string[] = [];
      for (const orderId of new Set(prepared.map((p) => p.shipment.orderId))) {
        const order = await tx.order.findUnique({
          where: { id: orderId },
          select: {
            orderNumber: true, status: true, shippingTotal: true, codFee: true, discountTotal: true, grandTotal: true,
            payments: { select: { id: true, provider: true, status: true } },
            ...orderCodInclude,
          },
        });
        if (!order) continue;
        const active = order.shipments.filter((s) => s.status !== "CANCELLED");
        const allDeliveredAndRemitted = active.length > 0 && active.every((s) => s.status === "DELIVERED" && s.codRemittanceLine);
        if (!allDeliveredAndRemitted) continue;
        const lines = await tx.codRemittanceLine.findMany({ where: { orderId }, select: { expectedAmount: true, collectedAmount: true } });
        const due = lines.reduce((sum, l) => sum + toPaise(l.expectedAmount), 0);
        const got = lines.reduce((sum, l) => sum + toPaise(l.collectedAmount), 0);
        if (got !== due || due !== toPaise(order.grandTotal)) {
          shortfalls.push(order.orderNumber);
          continue;
        }
        const cod = order.payments.find((p) => p.provider === "COD" && p.status === "COD_PENDING");
        if (!cod) continue;
        const changed = await tx.payment.updateMany({ where: { id: cod.id, status: "COD_PENDING" }, data: { status: "COD_COLLECTED", capturedAt: input.remittedAt } });
        if (changed.count === 1) settled.push(order.orderNumber);
      }

      await tx.auditLog.create({
        data: {
          actorId: input.actorId,
          action: "COD_REMITTANCE_RECORDED",
          entity: "CodRemittance",
          entityId: remittance.id,
          after: {
            reference: input.reference,
            parcels: prepared.length,
            collectedPaise: check.collectedTotalPaise,
            deductionPaise: check.deductionTotalPaise,
            netPaise: check.netPaise,
            shortfallPaise: check.shortfallPaise,
            settledOrders: settled,
            shortfallOrders: shortfalls,
          },
        },
      });
      if (shortfalls.length) {
        await tx.notification.create({
          data: {
            audience: "OWNER", channel: "IN_APP", type: "COD_REMITTANCE_SHORTFALL",
            title: "COD remittance shortfall",
            body: `Remittance ${input.reference}: collected less than due for ${shortfalls.join(", ")}. Payments left pending for follow-up with the courier.`,
            dedupeKey: `cod-shortfall-${remittance.id}`,
          },
        });
      }
      return { remittanceId: remittance.id, settledOrders: settled, shortfallOrders: shortfalls, netPaise: check.netPaise };
    },
    { isolationLevel: "Serializable", maxWait: 10000, timeout: 30000 },
  );
}
