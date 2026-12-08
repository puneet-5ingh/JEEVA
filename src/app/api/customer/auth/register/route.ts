import { hash } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { CUSTOMER_COOKIE, CUSTOMER_SESSION_DAYS, createCustomerToken, hashCustomerToken } from "@/lib/customer-auth";

export const runtime = "nodejs";
const schema = z.object({ name: z.string().trim().min(2).max(80), email: z.string().trim().email().max(254), phone: z.string().trim().regex(/^[6-9][0-9]{9}$/).optional().or(z.literal("")), password: z.string().min(8).max(72) });
export async function POST(request: NextRequest) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter a valid name, email, optional 10-digit Indian mobile number and password (minimum 8 characters)." }, { status: 400 });
    const { name, email, phone, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    if (await db.user.findFirst({ where: { OR: [{ email: normalizedEmail }, ...(phone ? [{ phone }] : [])] }, select: { id: true } })) return NextResponse.json({ error: "An account with this email or phone already exists. Please sign in." }, { status: 409 });
    const passwordHash = await hash(password, 12);
    const user = await db.user.create({ data: { name, email: normalizedEmail, phone: phone || null, passwordHash, role: "CUSTOMER" }, select: { id: true } });
    const token = createCustomerToken(); const expires = new Date(Date.now() + CUSTOMER_SESSION_DAYS * 86400000);
    await db.session.create({ data: { userId: user.id, sessionToken: hashCustomerToken(token), expires } });
    const response = NextResponse.json({ success: true });
    response.cookies.set(CUSTOMER_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires });
    return response;
  } catch (error) { console.error("Customer registration failed:", error); return NextResponse.json({ error: "Unable to create your account right now." }, { status: 500 }); }
}
