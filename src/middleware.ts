import { NextResponse, type NextRequest } from "next/server";

// Admin URLs are invisible to anyone without an owner or staff session cookie: they are sent to the store home.
// Edge code cannot read the database, so this checks only that the cookie exists. Every admin page still
// verifies the role and the second factor on the server, so a forged cookie gains nothing.
const OWNER_COOKIE = "jeeva_owner_session"; // must match OWNER_COOKIE in src/lib/owner-auth.ts
const OPEN_ADMIN_PATHS = new Set(["/admin/login", "/admin/two-factor"]);

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/");
  if (!isAdminArea || OPEN_ADMIN_PATHS.has(pathname) || request.cookies.has(OWNER_COOKIE)) {
    return NextResponse.next();
  }
  const home = request.nextUrl.clone();
  home.pathname = "/";
  home.search = "";
  return NextResponse.redirect(home);
}

export const config = { matcher: ["/admin/:path*"] };
