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
