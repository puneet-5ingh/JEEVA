import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

export const OWNER_COOKIE = "jeeva_owner_session";
export const OWNER_SESSION_DAYS = 7;

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function getOwnerSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(OWNER_COOKIE)?.value;

  if (!token || token.length > 200) return null;

  const session = await db.session.findUnique({
    where: { sessionToken: hashSessionToken(token) },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
        },
      },
    },
  });

  if (!session) return null;

  if (
    session.expires <= new Date() ||
    !session.user.isActive ||
    session.user.role !== "SUPER_ADMIN"
  ) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
  };
}