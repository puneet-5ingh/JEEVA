import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  OWNER_COOKIE,
  hashSessionToken,
} from "@/lib/owner-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get(OWNER_COOKIE)?.value;

    if (token && token.length <= 200) {
      const sessionToken = hashSessionToken(token);

      const session = await db.session.findUnique({
        where: { sessionToken },
        select: { id: true, userId: true, user: { select: { role: true } } },
      });

      if (session) {
        await db.$transaction([
          db.session.deleteMany({
            where: { id: session.id },
          }),
          db.auditLog.create({
            data: {
              actorId: session.userId,
              action: session.user.role === "SUPER_ADMIN" ? "OWNER_LOGOUT" : "STAFF_LOGOUT",
              entity: "User",
              entityId: session.userId,
              ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
            },
          }),
        ]);
      }
    }

    const response = NextResponse.json({ success: true });

    response.cookies.set({
      name: OWNER_COOKIE,
      value: "",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      expires: new Date(0),
    });

    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("Owner logout error:", error);

    return NextResponse.json(
      { error: "Unable to sign out right now." },
      { status: 500 }
    );
  }
}