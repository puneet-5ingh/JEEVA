import { randomBytes } from "node:crypto";
import { compare } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  OWNER_COOKIE,
  OWNER_SESSION_DAYS,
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
    if (!user || user.role !== "SUPER_ADMIN" || !user.isActive || !user.passwordHash) {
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

    const token = createSessionToken();
    const expires = new Date(
      Date.now() + OWNER_SESSION_DAYS * 24 * 60 * 60 * 1000
    );

    // Recheck the account inside the transaction before creating a session.
    await db.$transaction(async (tx) => {
      const activeOwner = await tx.user.findFirst({
        where: {
          id: user.id,
          role: "SUPER_ADMIN",
          isActive: true,
        },
        select: { id: true },
      });

      if (!activeOwner) {
        throw new Error("OWNER_ACCOUNT_UNAVAILABLE");
      }

      await tx.session.create({
        data: {
          sessionToken: hashSessionToken(token),
          userId: user.id,
          expires,
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "OWNER_LOGIN",
          entity: "User",
          entityId: user.id,
          ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
        },
      });
    });

    const response = NextResponse.json({ success: true });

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

    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}