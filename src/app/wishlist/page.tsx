import WishlistPage from "@/components/shop/WishlistPage";
import type { Metadata } from "next";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Wishlist", robots: { index: false, follow: false } };
export default function Page() { return <WishlistPage />; }
