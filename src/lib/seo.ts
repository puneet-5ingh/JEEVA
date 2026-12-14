/** Public site origin for absolute URLs (sitemap, canonical, structured data). */
export function siteUrl(): string {
  const raw = process.env.APP_URL?.trim() || "http://localhost:3000";
  try {
    return new URL(raw).origin;
  } catch {
    return "http://localhost:3000";
  }
}

export function absoluteUrl(path: string): string {
  return siteUrl() + (path.startsWith("/") ? path : `/${path}`);
}

/** Safely embed JSON-LD inside a <script> (prevents `</script>` breakout). */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
