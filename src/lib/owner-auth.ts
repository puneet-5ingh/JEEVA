import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

export const OWNER_COOKIE = "jeeva_owner_session";
export const OWNER_SESSION_DAYS = 7;
/** A password-only (pending 2FA) owner session lives at most this long. */
export const PENDING_2FA_MINUTES = 10;
export const MAX_SECOND_FACTOR_ATTEMPTS = 5;

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

async function loadSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(OWNER_COOKIE)?.value;
  if (!token || token.length > 200) return null;
  const session = await db.session.findUnique({
    where: { sessionToken: hashSessionToken(token) },
    include: {
      user: {
        select: {
          id: true, email: true, name: true, role: true, isActive: true, totpEnabledAt: true,
          adminRole: { select: { permissions: true } },
        },
      },
    },
  });
  if (!session) return null;
  const expiredPending =
    session.user.role === "SUPER_ADMIN" &&
    !session.secondFactorAt &&
    session.createdAt.getTime() + PENDING_2FA_MINUTES * 60000 < Date.now();
  if (session.expires <= new Date() || !session.user.isActive || expiredPending) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  return session;
}

/**
 * Fully authenticated owner (SUPER_ADMIN with the second factor verified on
 * this session). A password-only owner session returns null everywhere.
 */
export async function getOwnerSession() {
  const session = await loadSession();
  // Staff sessions are simply not owner sessions: deny without signing them out.
  if (!session || session.user.role !== "SUPER_ADMIN" || !session.secondFactorAt) return null;
  return { id: session.user.id, email: session.user.email, name: session.user.name };
}

export type PendingOwner = {
  sessionId: string;
  userId: string;
  email: string;
  enrolled: boolean;
  attempts: number;
};

/**
 * Owner who has passed the password step but not yet the second factor. Used
 * only by the 2FA verify/enrol routes and the /admin/two-factor page.
 */
export async function getPendingOwner(): Promise<PendingOwner | null> {
  const session = await loadSession();
  if (!session || session.user.role !== "SUPER_ADMIN" || session.secondFactorAt) return null;
  return {
    sessionId: session.id,
    userId: session.user.id,
    email: session.user.email,
    enrolled: Boolean(session.user.totpEnabledAt),
    attempts: session.secondFactorAttempts,
  };
}

export type AdminActor = {
  id: string;
  email: string;
  name: string | null;
  role: "SUPER_ADMIN" | "ADMIN";
  permissions: string[];
  isOwner: boolean;
};

/**
 * Session for the owner (2FA-verified) OR an active staff member (role ADMIN).
 * Only call this from routes and pages that are explicitly opened to staff;
 * pair it with hasPermission(). Every other admin route uses getOwnerSession().
 */
export async function getAdminSession(): Promise<AdminActor | null> {
  const session = await loadSession();
  if (!session) return null;
  const role = session.user.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") return null;
  if (role === "SUPER_ADMIN" && !session.secondFactorAt) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role,
    permissions: role === "SUPER_ADMIN" ? [] : session.user.adminRole?.permissions ?? [],
    isOwner: role === "SUPER_ADMIN",
  };
}
