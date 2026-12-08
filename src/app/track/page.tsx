import type { Metadata } from "next";
import TrackOrderClient from "@/components/shop/TrackOrderClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Track your order | JEEVA",
  description: "Securely follow your JEEVA order journey.",
  robots: {
    index: false,
    follow: false,
  },
};

type TrackPageProps = {
  searchParams: Promise<{
    token?: string | string[];
  }>;
};

export default async function TrackPage({ searchParams }: TrackPageProps) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  return <TrackOrderClient token={token} />;
}
