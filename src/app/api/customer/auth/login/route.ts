import { compare } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { CUSTOMER_COOKIE, CUSTOMER_SESSION_DAYS, createCustomerToken, hashCustomerToken } from "@/lib/customer-auth";
export const runtime = "nodejs";
const schema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(200) });
export async function POST(request: NextRequest) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
    const user = await db.user.findUnique({ where: { email: parsed.data.email.toLowerCase() }, select: { id: true, role: true, isActive: true, emailVerified: true, passwordHash: true, failedLoginCount: true, lockedUntil: true } });
    if (!user || user.role !== "CUSTOMER" || !user.isActive || !user.passwordHash) return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    if (!user.emailVerified) return NextResponse.json({ error: "Please verify your email before signing in.", verificationRequired: true }, { status: 403 });
    if (user.lockedUntil && user.lockedUntil > new Date()) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
    if (!(await compare(parsed.data.password, user.passwordHash))) {
      const count = user.failedLoginCount + 1;
      await db.user.update({ where: { id: user.id }, data: { failedLoginCount: { increment: 1 }, ...(count >= 5 ? { lockedUntil: new Date(Date.now() + 15 * 60000) } : {}) } });
      return NextResponse.json({ error: "Invalid email or password." }, { status: count >= 5 ? 429 : 401 });
    }
    const token = createCustomerToken(); const expires = new Date(Date.now() + CUSTOMER_SESSION_DAYS * 86400000);
    await db.$transaction([db.session.create({ data: { userId: user.id, sessionToken: hashCustomerToken(token), expires } }), db.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } })]);
    const response = NextResponse.json({ success: true });
    response.cookies.set(CUSTOMER_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires });
    return response;
  } catch (error) { console.error("Customer login failed:", error); return NextResponse.json({ error: "Unable to sign in right now." }, { status: 500 }); }
}
