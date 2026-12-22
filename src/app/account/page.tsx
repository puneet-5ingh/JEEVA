import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/customer-auth";
import { db } from "@/lib/db";
import AccountDashboard from "@/components/account/AccountDashboard";

export const metadata = { title: "My account" };

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const customer = await getCustomerSession();
  if (!customer) redirect("/account/login");

  const [user, orders, addresses, totalOrders, activeOrders, deliveredOrders, activeOrder] = await Promise.all([
    db.user.findUnique({
      where: { id: customer.id },
      select: {
        emailVerified: true,
        createdAt: true,
        consentPersonalization: true,
        consentMarketing: true,
        consentCartReminders: true,
      },
    }),
    db.order.findMany({
      where: { userId: customer.id },
      orderBy: { placedAt: "desc" },
      take: 5,
      select: { id: true, orderNumber: true, status: true, grandTotal: true, placedAt: true, estimatedDeliveryAt: true },
    }),
    db.address.findMany({
      where: { userId: customer.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    }),
    db.order.count({ where: { userId: customer.id } }),
    db.order.count({ where: { userId: customer.id, status: { notIn: ["DELIVERED", "CANCELLED", "RETURNED", "REFUNDED"] } } }),
    db.order.count({ where: { userId: customer.id, status: "DELIVERED" } }),
    db.order.findFirst({
      where: { userId: customer.id, status: { notIn: ["DELIVERED", "CANCELLED", "RETURNED", "REFUNDED"] } },
      orderBy: { placedAt: "desc" },
      select: { id: true, orderNumber: true, status: true, placedAt: true, estimatedDeliveryAt: true },
    }),
  ]);

  return (
    <AccountDashboard
      customer={customer}
      profile={{
        emailVerified: user?.emailVerified ? user.emailVerified.toISOString() : null,
        memberSince: (user?.createdAt ?? new Date()).toISOString(),
        consents: {
          personalization: user?.consentPersonalization ?? false,
          marketing: user?.consentMarketing ?? false,
          cartReminders: user?.consentCartReminders ?? false,
        },
      }}
      activeOrder={
        activeOrder
          ? {
              id: activeOrder.id,
              orderNumber: activeOrder.orderNumber,
              status: activeOrder.status,
              placedAt: activeOrder.placedAt.toISOString(),
              estimatedDeliveryAt: activeOrder.estimatedDeliveryAt?.toISOString() ?? null,
            }
          : null
      }
      orders={orders.map((order) => ({
        ...order,
        grandTotal: Number(order.grandTotal),
        placedAt: order.placedAt.toISOString(),
        estimatedDeliveryAt: order.estimatedDeliveryAt?.toISOString() ?? null,
      }))}
      addresses={addresses}
      stats={{ totalOrders, activeOrders, deliveredOrders, savedAddresses: addresses.length }}
    />
  );
}
