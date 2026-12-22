import { redirect } from "next/navigation";

export const metadata = { title: "Products" };

// Removed: sellers list their own products; product-to-seller assignment stays in the product editor.
export default function RemovedPage() {
  redirect("/admin/products");
}
