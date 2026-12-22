import { redirect } from "next/navigation";

export const metadata = { title: "Marketplace health" };

// Removed: forecasts and category demand now live on the dashboard and Marketplace health, with the profit simulator.
export default function RemovedPage() {
  redirect("/admin/marketplace");
}
