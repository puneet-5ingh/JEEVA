import { redirect } from "next/navigation";

export const metadata = { title: "Dashboard" };

// Removed: the dashboard (Right now, action centre) covers this overview.
export default function RemovedPage() {
  redirect("/admin");
}
