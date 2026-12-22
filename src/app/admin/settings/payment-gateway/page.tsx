import { requirePagePermission } from "@/lib/admin-page-guard";
import { loadGatewayOverview } from "@/lib/payments/gateway-admin";
import PaymentGatewaySelector from "@/components/admin/PaymentGatewaySelector";

export const metadata = { title: "Payment gateway" };

export const dynamic = "force-dynamic";

export default async function PaymentGatewaySettingsPage() {
  const actor = await requirePagePermission("payments:read", "/admin/settings/payment-gateway");
  const overview = await loadGatewayOverview();
  return <PaymentGatewaySelector initial={overview} canSwitch={actor.isOwner} />;
}
