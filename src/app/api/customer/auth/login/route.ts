import { compare } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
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
    const guestToken = (await cookies()).get("jeeva_cart")?.value;
    await db.$transaction(async (tx) => {
      await tx.session.create({ data: { userId: user.id, sessionToken: hashCustomerToken(token), expires } });
      await tx.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
      if (guestToken) {
        const guestCart = await tx.cart.findUnique({ where: { guestToken }, include: { items: true } });
        const accountCart = await tx.cart.findUnique({ where: { userId: user.id }, include: { items: true } });
        if (guestCart && accountCart && guestCart.id !== accountCart.id) {
          for (const item of guestCart.items) {
            const variant = await tx.productVariant.findUnique({ where: { id: item.variantId }, select: { stock: true } });
            if (!variant || variant.stock < 1) continue;
            const existing = accountCart.items.find((row) => row.variantId === item.variantId);
            const quantity = Math.min(variant.stock, (existing?.quantity ?? 0) + item.quantity);
            await tx.cartItem.upsert({
              where: { cartId_variantId: { cartId: accountCart.id, variantId: item.variantId } },
              create: { cartId: accountCart.id, variantId: item.variantId, quantity, savedForLater: item.savedForLater },
              update: { quantity, savedForLater: Boolean(existing?.savedForLater && item.savedForLater) },
            });
          }
          await tx.cart.delete({ where: { id: guestCart.id } });
          await tx.cart.update({ where: { id: accountCart.id }, data: { guestToken } });
        } else if (guestCart && !accountCart) {
          await tx.cart.update({ where: { id: guestCart.id }, data: { userId: user.id } });
        } else if (!guestCart && accountCart) {
          await tx.cart.update({ where: { id: accountCart.id }, data: { guestToken } });
        }
      }
    });
    const response = NextResponse.json({ success: true });
    response.cookies.set(CUSTOMER_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires });
    return response;
  } catch (error) { console.error("Customer login failed:", error); return NextResponse.json({ error: "Unable to sign in right now." }, { status: 500 }); }
}
