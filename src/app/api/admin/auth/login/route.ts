import { randomBytes } from "node:crypto";
import { compare } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { checkSchemaReady, SCHEMA_FIX_HINT } from "@/lib/schema-health";
import { notifyOwnerSecurity } from "@/lib/owner-security-alert";
import {
  OWNER_COOKIE,
  OWNER_SESSION_DAYS,
  PENDING_2FA_MINUTES,
  createSessionToken,
  hashSessionToken,
} from "@/lib/owner-auth";

export const runtime = "nodejs";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
});

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid email address and password." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const password = parsed.data.password;

    const user = await db.user.findUnique({
      where: { email },
      select: {
        id: true,
        passwordHash: true,
        role: true,
        isActive: true,
        failedLoginCount: true,
        lockedUntil: true,
      },
    });

    // Do not reveal whether an email belongs to an owner account.
    // Owner (SUPER_ADMIN) or staff (ADMIN). Staff permissions are enforced per route.
    if (!user || (user.role !== "SUPER_ADMIN" && user.role !== "ADMIN") || !user.isActive || !user.passwordHash) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429 }
      );
    }

    const passwordMatches = await compare(password, user.passwordHash);

    if (!passwordMatches) {
      if (user.role === "SUPER_ADMIN") {
        const attemptIp = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
        void notifyOwnerSecurity(
          email,
          "JEEVA: wrong password on the owner account",
          `A wrong password was entered for your owner account at ${new Date().toISOString()} from IP ${attemptIp.slice(0, 64)}. If this was not you, change your password and review active sessions.`
        );
      }
      const nextCount = user.failedLoginCount + 1;
      const lockedUntil =
        nextCount >= MAX_FAILED_ATTEMPTS
          ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
          : null;

      await db.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: { increment: 1 },
          ...(lockedUntil ? { lockedUntil } : {}),
        },
      });

      return NextResponse.json(
        {
          error: lockedUntil
            ? "Too many attempts. Account temporarily locked."
            : "Invalid email or password.",
        },
        { status: lockedUntil ? 429 : 401 }
      );
    }

    const isOwner = user.role === "SUPER_ADMIN";
    if (isOwner) {
      const attemptIp = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      void notifyOwnerSecurity(
        email,
        "JEEVA: owner sign-in started",
        `Your owner password was accepted at ${new Date().toISOString()} from IP ${attemptIp.slice(0, 64)}. Sign-in is complete only after the second factor. If this was not you, change your password now.`
      );
    }
    const clientIp = request.headers.get("x-real-ip")?.slice(0, 64) ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) ?? null;
    const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;
    const token = createSessionToken();
    const expires = new Date(
      Date.now() + OWNER_SESSION_DAYS * 24 * 60 * 60 * 1000
    );

    // Recheck the account inside the transaction before creating a session.
    await db.$transaction(async (tx) => {
      const activeOwner = await tx.user.findFirst({
        where: {
          id: user.id,
          role: { in: ["SUPER_ADMIN", "ADMIN"] },
          isActive: true,
        },
        select: { id: true },
      });

      if (!activeOwner) {
        throw new Error("OWNER_ACCOUNT_UNAVAILABLE");
      }

      // Staff sessions are complete after the password. Owner sessions start
      // PENDING (secondFactorAt = null) and grant nothing until 2FA succeeds.
      await tx.session.create({
        data: {
          sessionToken: hashSessionToken(token),
          userId: user.id,
          expires: isOwner ? new Date(Date.now() + PENDING_2FA_MINUTES * 60000) : expires,
          secondFactorAt: isOwner ? null : new Date(),
          ip: clientIp,
          userAgent,
        },
      });

      // The password lockout counter resets only for staff here; for the owner
      // it resets after the second factor succeeds.
      if (!isOwner) {
        await tx.user.update({
          where: { id: user.id },
          data: {
            failedLoginCount: 0,
            lockedUntil: null,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: isOwner ? "OWNER_PASSWORD_OK_2FA_PENDING" : "STAFF_LOGIN",
          entity: "User",
          entityId: user.id,
          ip: clientIp,
          after: { userAgent },
        },
      });
    });

    const response = NextResponse.json({ success: true, twoFactorRequired: isOwner, next: isOwner ? "/admin/two-factor" : undefined });

    response.cookies.set({
      name: OWNER_COOKIE,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      expires,
    });

    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    if (error instanceof Error && error.message === "OWNER_ACCOUNT_UNAVAILABLE") {
      return NextResponse.json(
        { error: "Owner account is unavailable." },
        { status: 403 }
      );
    }

    console.error("Owner login error:", error);

    // Most common cause after an update: new migrations not applied yet.
    const schema = await checkSchemaReady();
    if (!schema.ok) {
      console.error("[JEEVA] Missing migrations:", schema.missing.join(", "));
      return NextResponse.json(
        { error: process.env.NODE_ENV === "production" ? "Sign-in is temporarily unavailable. Please try again shortly." : SCHEMA_FIX_HINT },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}