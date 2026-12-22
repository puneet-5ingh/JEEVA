import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import CouponManager from "@/components/admin/CouponManager";

export const metadata = { title: "Coupons" };

export const dynamic = "force-dynamic";

export default async function CouponsPage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fcoupons");
  const coupons = await db.coupon.findMany({ where: { isDemo: false }, orderBy: { endsAt: "desc" }, take: 200 });
  return (
    <CouponManager
      coupons={coupons.map((c) => ({
        id: c.id, code: c.code, type: c.type, value: c.value.toString(), minOrder: c.minOrder.toString(),
        maxDiscount: c.maxDiscount?.toString() ?? null, startsAt: c.startsAt.toISOString(), endsAt: c.endsAt.toISOString(),
        usageLimit: c.usageLimit, usedCount: c.usedCount, perUserLimit: c.perUserLimit, isActive: c.isActive,
      }))}
    />
  );
}
