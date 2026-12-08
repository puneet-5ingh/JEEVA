import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { CUSTOMER_COOKIE, hashCustomerToken } from "@/lib/customer-auth";
import { db } from "@/lib/db";
export async function POST() {
  const store = await cookies(); const token = store.get(CUSTOMER_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { sessionToken: hashCustomerToken(token) } });
  const response = NextResponse.json({ success: true });
  response.cookies.set(CUSTOMER_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
