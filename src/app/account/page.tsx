import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/customer-auth";
import { db } from "@/lib/db";
import AccountDashboard from "@/components/account/AccountDashboard";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const customer = await getCustomerSession();
  if (!customer) redirect("/account/login");

  const [orders, addresses, totalOrders, activeOrders, deliveredOrders] = await Promise.all([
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
  ]);

  return (
    <AccountDashboard
      customer={customer}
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
