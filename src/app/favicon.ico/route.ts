import { brandIcon } from "@/lib/brand-icon";

// Browsers, crawlers and Google ask for /favicon.ico by default; answer with the JEEVA infinity mark.
export const dynamic = "force-static";

export async function GET() {
  const image = brandIcon(48, { rounded: true });
  return new Response(image.body, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
