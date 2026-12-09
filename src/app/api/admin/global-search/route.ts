import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (query.length < 2) return NextResponse.json({ results: [] });
  const contains = { contains: query, mode: "insensitive" as const };

  try {
    const [orders, products, customers, suppliers] = await Promise.all([
      db.order.findMany({
        where: { OR: [{ orderNumber: contains }, { email: contains }, { id: contains }] },
        orderBy: { placedAt: "desc" }, take: 6,
        select: { id: true, orderNumber: true, email: true, status: true },
      }),
      db.product.findMany({
        where: { deletedAt: null, OR: [{ title: contains }, { slug: contains }] },
        orderBy: { updatedAt: "desc" }, take: 6,
        select: { id: true, title: true, slug: true, status: true },
      }),
      db.user.findMany({
        where: { role: "CUSTOMER", OR: [{ name: contains }, { email: contains }] },
        orderBy: { createdAt: "desc" }, take: 6,
        select: { id: true, name: true, email: true },
      }),
      db.seller.findMany({
        where: { OR: [{ name: contains }, { businessName: contains }, { email: contains }] },
        orderBy: { updatedAt: "desc" }, take: 6,
        select: { id: true, name: true, businessName: true, email: true, status: true },
      }),
    ]);

    const results = [
      ...orders.map((item) => ({ type: "Order", title: item.orderNumber, detail: item.email, status: item.status, href: `/admin/orders?search=${encodeURIComponent(item.orderNumber)}` })),
      ...products.map((item) => ({ type: "Product", title: item.title, detail: item.slug, status: item.status, href: `/admin/products?search=${encodeURIComponent(item.title)}` })),
      ...customers.map((item) => ({ type: "Customer", title: item.name || item.email, detail: item.email, status: "CUSTOMER", href: `/admin/customers?search=${encodeURIComponent(item.email)}` })),
      ...suppliers.map((item) => ({ type: "Supplier", title: item.businessName || item.name, detail: item.email || item.name, status: item.status, href: `/admin/sellers?search=${encodeURIComponent(item.name)}` })),
    ];
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: "Global search is temporarily unavailable." }, { status: 500 });
  }
}
