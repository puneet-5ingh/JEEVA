import { NextResponse, type NextRequest } from "next/server";

// Admin URLs are invisible to anyone without an owner or staff session cookie: they are sent to the store home.
// Edge code cannot read the database, so this checks only that the cookie exists. Every admin page still
// verifies the role and the second factor on the server, so a forged cookie gains nothing.
const OWNER_COOKIE = "jeeva_owner_session"; // must match OWNER_COOKIE in src/lib/owner-auth.ts
const OPEN_ADMIN_PATHS = new Set(["/admin/login", "/admin/two-factor"]);

/*
 * Bot protection.
 * 1. Scrapers and SEO crawlers that copy the catalogue are refused (403). Search engines and link previews
 *    (Google, Bing, WhatsApp, Facebook, X, LinkedIn...) are NOT on this list and stay welcome.
 * 2. Every IP gets a request budget per minute (pages and API). Past it, 429 with Retry-After.
 * Payment/courier webhooks, cron jobs and health checks are never limited here (they verify their own secret).
 */
const BLOCKED_AGENTS = /(bytespider|ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|dataforseobot|megaindex|petalbot|serpstatbot|seekportbot|zoominfobot|barkrowler|sitecheckerbot|python-requests|python-urllib|aiohttp|scrapy|go-http-client|libwww-perl|java\/|okhttp|httpclient|wget|masscan|zgrab|nikto|sqlmap|nmap)/i;
const NEVER_LIMIT = /^\/(api\/webhooks\/|api\/cron\/|api\/health|_next\/|media\/|favicon|icon|apple-icon|pwa-icon|manifest|robots\.txt|sitemap\.xml)/;

const WINDOW_MS = 60_000;
const PAGE_BUDGET = 180; // pages and other GET requests per IP per minute
const API_WRITE_BUDGET = 40; // POST/PUT/PATCH/DELETE to the API per IP per minute

type Bucket = { start: number; pages: number; writes: number };
const g = globalThis as unknown as { __jeevaBotBuckets?: Map<string, Bucket> };
const buckets = (g.__jeevaBotBuckets ??= new Map());

function clientIp(request: NextRequest) {
  return (request.headers.get("x-forwarded-for")?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "unknown").trim();
}

function overBudget(request: NextRequest, pathname: string): number {
  const now = Date.now();
  const ip = clientIp(request);
  // Without a real client address (no proxy header, or local traffic) every visitor would share one budget,
  // so the limit is skipped rather than blocking everyone.
  if (ip === "unknown" || ip === "127.0.0.1" || ip === "::1" || ip.startsWith("::ffff:127.")) return 0;
  let bucket = buckets.get(ip);
  if (!bucket || now - bucket.start > WINDOW_MS) {
    bucket = { start: now, pages: 0, writes: 0 };
    buckets.set(ip, bucket);
    // Old windows are dropped now and then so the map stays small.
    if (buckets.size > 5000) for (const [key, value] of buckets) if (now - value.start > WINDOW_MS) buckets.delete(key);
  }
  const write = pathname.startsWith("/api/") && request.method !== "GET" && request.method !== "HEAD";
  if (write) bucket.writes += 1;
  else bucket.pages += 1;
  const over = write ? bucket.writes > API_WRITE_BUDGET : bucket.pages > PAGE_BUDGET;
  return over ? Math.max(1, Math.ceil((bucket.start + WINDOW_MS - now) / 1000)) : 0;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!NEVER_LIMIT.test(pathname)) {
    const agent = request.headers.get("user-agent") ?? "";
    if (!agent.trim() || BLOCKED_AGENTS.test(agent)) {
      return new NextResponse("Automated access is not allowed.", { status: 403, headers: { "Content-Type": "text/plain" } });
    }
    const wait = overBudget(request, pathname);
    if (wait > 0) {
      return new NextResponse("Too many requests. Please slow down.", { status: 429, headers: { "Content-Type": "text/plain", "Retry-After": String(wait) } });
    }
  }

  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/");
  if (!isAdminArea || OPEN_ADMIN_PATHS.has(pathname) || request.cookies.has(OWNER_COOKIE)) {
    return NextResponse.next();
  }
  const home = request.nextUrl.clone();
  home.pathname = "/";
  home.search = "";
  return NextResponse.redirect(home);
}

// Everything except static build files and images (those are cheap and cached by the browser).
export const config = { matcher: ["/((?!_next/static|_next/image|media/).*)"] };
