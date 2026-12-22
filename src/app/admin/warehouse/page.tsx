import AdminPageHeader from "@/components/admin/AdminPageHeader";
import WarehouseClient, { type WarehouseParcel } from "@/components/admin/WarehouseClient";
import { requirePagePermission } from "@/lib/admin-page-guard";
import { db } from "@/lib/db";

export const metadata = { title: "Warehouse" };

export const dynamic = "force-dynamic";

export default async function AdminWarehousePage() {
  const actor = await requirePagePermission("warehouse:operate", "/admin/warehouse");
  const isOwner = actor.role === "SUPER_ADMIN";

  const rows = await db.shipment.findMany({
    where: {
      status: "CREATED",
      order: { isDemo: false, status: { in: ["CONFIRMED", "PROCESSING", "PACKING", "EXCEPTION", "ON_HOLD"] } },
    },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: {
      id: true,
      createdAt: true,
      courier: true,
      trackingNumber: true,
      bookingState: true,
      weightGrams: true,
      lengthCm: true,
      breadthCm: true,
      heightCm: true,
      order: { select: { orderNumber: true, status: true } },
      items: {
        select: { id: true, quantity: true, orderItem: { select: { skuSnapshot: true, titleSnapshot: true } } },
      },
      pick: {
        select: {
          status: true,
          packNote: true,
          pickingBy: { select: { name: true, email: true } },
          packedBy: { select: { name: true, email: true } },
          lines: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              expectedQty: true,
              pickedQty: true,
              shortQty: true,
              shipmentItem: { select: { orderItem: { select: { skuSnapshot: true, titleSnapshot: true } } } },
            },
          },
        },
      },
      pickExceptions: {
        orderBy: { reportedAt: "asc" },
        select: {
          id: true,
          status: true,
          shortQty: true,
          reason: true,
          resolution: true,
          reportedAt: true,
          pickLine: { select: { shipmentItem: { select: { orderItem: { select: { skuSnapshot: true, titleSnapshot: true } } } } } },
        },
      },
    },
  });

  const parcels: WarehouseParcel[] = rows.map((row) => {
    const pick = row.pick;
    const lines = pick
      ? pick.lines.map((line) => ({
          id: line.id,
          sku: line.shipmentItem.orderItem.skuSnapshot,
          title: line.shipmentItem.orderItem.titleSnapshot,
          expectedQty: line.expectedQty,
          pickedQty: line.pickedQty,
          shortQty: line.shortQty,
        }))
      : row.items.map((item) => ({
          id: item.id,
          sku: item.orderItem.skuSnapshot,
          title: item.orderItem.titleSnapshot,
          expectedQty: item.quantity,
          pickedQty: 0,
          shortQty: 0,
        }));

    return {
      id: row.id,
      orderNumber: row.order.orderNumber,
      orderStatus: row.order.status,
      createdAt: row.createdAt.toISOString(),
      courier: row.courier,
      trackingNumber: row.trackingNumber,
      bookingState: row.bookingState,
      pickStatus: pick ? pick.status : "NONE",
      pickingBy: pick?.pickingBy ? (pick.pickingBy.name ?? pick.pickingBy.email) : null,
      packedBy: pick?.packedBy ? (pick.packedBy.name ?? pick.packedBy.email) : null,
      packNote: pick?.packNote ?? null,
      dims: row.weightGrams
        ? { weightGrams: row.weightGrams, lengthCm: row.lengthCm ?? 0, breadthCm: row.breadthCm ?? 0, heightCm: row.heightCm ?? 0 }
        : null,
      lines,
      exceptions: row.pickExceptions.map((exception) => ({
        id: exception.id,
        sku: exception.pickLine.shipmentItem.orderItem.skuSnapshot,
        title: exception.pickLine.shipmentItem.orderItem.titleSnapshot,
        shortQty: exception.shortQty,
        reason: exception.reason,
        status: exception.status,
        resolution: exception.resolution,
        reportedAt: exception.reportedAt.toISOString(),
      })),
    };
  });

  return (
    <div className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Fulfilment"
        title="Warehouse"
        description="Pick, verify and pack parcels. When every parcel of an order is packed, the order moves to ready-for-pickup. Stock moves when the courier collects the parcel."
      />
      <WarehouseClient parcels={parcels} isOwner={isOwner} />
    </div>
  );
}
