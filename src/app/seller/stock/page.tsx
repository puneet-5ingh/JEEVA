import { redirect } from "next/navigation";

// The Stock page is replaced by Inventory, which shows the same data and allows changes.
export default function SellerStockRedirect() {
  redirect("/seller/inventory");
}
