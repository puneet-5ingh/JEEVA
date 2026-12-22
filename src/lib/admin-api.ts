import { NextRequest, NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";

/** Owner-only guard for admin APIs. Write calls must also come from the admin site itself. */
export async function requireOwner(request: NextRequest, write = false) {
  const owner = await getOwnerSession();
  if (!owner) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  if (write && !isSameOriginRequest(request)) return { error: NextResponse.json({ error: "Invalid request origin." }, { status: 403 }) } as const;
  return { owner } as const;
}

export const badRequest = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}
