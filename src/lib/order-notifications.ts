import type { Prisma } from "@prisma/client";

export async function queueCustomerWhatsAppNotification(
  tx: Prisma.TransactionClient,
  input: {
    userId: string | null;
    phone?: string | null;
    type: string;
    title: string;
    body: string;
    dedupeKey: string;
    data?: Prisma.InputJsonValue;
  },
) {
  if (!input.phone) return;
  await tx.notification.createMany({
    data: [{
      audience: "USER", userId: input.userId, channel: "WHATSAPP",
      type: input.type, title: input.title, body: input.body,
      recipient: input.phone, status: "PENDING",
      dedupeKey: input.dedupeKey + "-whatsapp", data: input.data,
    }],
    skipDuplicates: true,
  });
}

export async function queueOwnerOrderAlert(
  tx: Prisma.TransactionClient,
  input: { type: string; title: string; body: string; dedupeKey: string; data?: Prisma.InputJsonValue },
) {
  const rows = [
    ...(process.env.OWNER_EMAIL ? [{
      audience: "OWNER", channel: "EMAIL" as const, type: input.type,
      title: input.title, body: input.body, recipient: process.env.OWNER_EMAIL,
      status: "PENDING" as const, dedupeKey: input.dedupeKey + "-email", data: input.data,
    }] : []),
    ...(process.env.OWNER_WHATSAPP ? [{
      audience: "OWNER", channel: "WHATSAPP" as const, type: input.type,
      title: input.title, body: input.body, recipient: process.env.OWNER_WHATSAPP,
      status: "PENDING" as const, dedupeKey: input.dedupeKey + "-whatsapp", data: input.data,
    }] : []),
  ];
  if (rows.length) await tx.notification.createMany({ data: rows, skipDuplicates: true });
}
