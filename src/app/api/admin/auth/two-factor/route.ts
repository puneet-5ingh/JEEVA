import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  createSessionToken,
  getPendingOwner,
  hashSessionToken,
  MAX_SECOND_FACTOR_ATTEMPTS,
  OWNER_COOKIE,
  OWNER_SESSION_DAYS,
  type PendingOwner,
} from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import {
  base32Encode,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
  newTotpSecret,
  otpauthUri,
  verifyTotp,
} from "@/lib/totp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Account-wide failures before a 15-minute lock (across ALL pending sessions). */
const MAX_ACCOUNT_FAILURES = 5;
const LOCK_MINUTES = 15;

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enrolStart") }),
  z.object({ action: z.literal("enrolConfirm"), code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your app.") }),
  z.object({ action: z.literal("verify"), code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your app.") }),
  z.object({ action: z.literal("recovery"), code: z.string().trim().min(8).max(20) }),
]);

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function clientIp(request: NextRequest) {
  return request.headers.get("x-real-ip")?.slice(0, 64) ?? null;
}

/**
 * Atomically reserve one guess BEFORE checking any code, so parallel requests
 * cannot exceed the limit. Reserves on both the session and the account.
 */
async function reserveAttempt(pending: PendingOwner): Promise<boolean> {
  const session = await db.session.updateMany({
    where: { id: pending.sessionId, secondFactorAt: null, secondFactorAttempts: { lt: MAX_SECOND_FACTOR_ATTEMPTS } },
    data: { secondFactorAttempts: { increment: 1 } },
  });
  if (session.count !== 1) return false;
  const account = await db.user.updateMany({
    where: { id: pending.userId, secondFactorFailures: { lt: MAX_ACCOUNT_FAILURES }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }] },
    data: { secondFactorFailures: { increment: 1 } },
  });
  return account.count === 1;
}

/** Lock the account and kill every pending owner session. */
async function lockOut(pending: PendingOwner, ip: string | null) {
  await db.$transaction([
    db.user.update({ where: { id: pending.userId }, data: { lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60000), secondFactorFailures: 0 } }),
    db.session.deleteMany({ where: { userId: pending.userId, secondFactorAt: null } }),
    db.auditLog.create({ data: { actorId: pending.userId, action: "OWNER_2FA_LOCKOUT", entity: "User", entityId: pending.userId, ip } }),
    db.notification.createMany({
      data: [
        { audience: "OWNER", channel: "IN_APP", type: "OWNER_2FA_LOCKOUT", title: "Repeated failed 2FA attempts", body: `Owner sign-in locked for ${LOCK_MINUTES} minutes after repeated wrong codes${ip ? ` from ${ip}` : ""}. Your password may be known to someone else. Change it.` },
        { audience: "OWNER", channel: "EMAIL", type: "OWNER_2FA_LOCKOUT", title: "JEEVA security alert: repeated failed sign-in codes", body: `Someone entered your correct password but wrong two-step codes repeatedly${ip ? ` (IP ${ip})` : ""}. Sign-in is locked for ${LOCK_MINUTES} minutes. If this wasn't you, change your password now.`, recipient: pending.email, status: "PENDING" },
      ],
    }),
  ]);
}

async function failed(pending: PendingOwner, ip: string | null, reason: string) {
  await db.auditLog.create({ data: { actorId: pending.userId, action: "OWNER_2FA_FAILED", entity: "User", entityId: pending.userId, ip, after: { reason } } });
  const user = await db.user.findUnique({ where: { id: pending.userId }, select: { secondFactorFailures: true } });
  if ((user?.secondFactorFailures ?? 0) >= MAX_ACCOUNT_FAILURES) {
    await lockOut(pending, ip);
    return reply({ error: `Too many wrong codes. Sign-in is locked for ${LOCK_MINUTES} minutes.` }, 429);
  }
  return reply({ error: "That code is not valid. Try again." }, 400);
}

/** Activate the session under a NEW token (rotation), record sign-in, alert on new device. */
async function completeSignIn(pending: PendingOwner, request: NextRequest, method: string, body: Record<string, unknown>) {
  const ip = clientIp(request);
  const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;
  const knownDevice = userAgent
    ? await db.auditLog.findFirst({ where: { actorId: pending.userId, action: "OWNER_LOGIN", after: { path: ["userAgent"], equals: userAgent } }, select: { id: true } })
    : null;
  const token = createSessionToken();
  const expires = new Date(Date.now() + OWNER_SESSION_DAYS * 86400000);
  await db.$transaction([
    db.session.update({
      where: { id: pending.sessionId },
      data: { sessionToken: hashSessionToken(token), secondFactorAt: new Date(), expires, totpEnrolSecretEnc: null },
    }),
    db.user.update({ where: { id: pending.userId }, data: { failedLoginCount: 0, secondFactorFailures: 0, lockedUntil: null } }),
    db.auditLog.create({ data: { actorId: pending.userId, action: "OWNER_LOGIN", entity: "User", entityId: pending.userId, ip, after: { method, userAgent } } }),
  ]);
  if (!knownDevice) {
    await db.notification.createMany({
      data: [
        { audience: "OWNER", channel: "IN_APP", type: "OWNER_NEW_DEVICE", title: "New device signed in", body: `Owner sign-in from a new browser/device${ip ? ` (IP ${ip})` : ""}. If this wasn't you, revoke the session under Security and change your password.` },
        { audience: "OWNER", channel: "EMAIL", type: "OWNER_NEW_DEVICE", title: "JEEVA: new device signed in to your owner account", body: `A new device signed in to the JEEVA owner account${ip ? ` from IP ${ip}` : ""} at ${new Date().toISOString()}. If this wasn't you, change your password immediately.`, recipient: pending.email, status: "PENDING" },
      ],
    });
  }
  const response = reply({ ok: true, ...body });
  response.cookies.set({ name: OWNER_COOKIE, value: token, httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", expires });
  return response;
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return reply({ error: "Cross-origin request rejected." }, 403);
  const pending = await getPendingOwner();
  if (!pending) return reply({ error: "Your sign-in expired. Please sign in again." }, 401);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
  const input = parsed.data;
  const ip = clientIp(request);

  const user = await db.user.findUnique({
    where: { id: pending.userId },
    select: { totpSecretEnc: true, totpEnabledAt: true, totpLastCounter: true, recoveryCodeHashes: true, lockedUntil: true },
  });
  if (!user) return reply({ error: "Account unavailable." }, 403);
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await db.session.deleteMany({ where: { id: pending.sessionId } });
    return reply({ error: "Sign-in is temporarily locked. Try again later." }, 429);
  }

  // ── First-time enrolment: the secret is bound to THIS session, never the user row,
  //    so a parallel sign-in cannot swap it. Blocked once 2FA is enabled.
  if (input.action === "enrolStart") {
    if (user.totpEnabledAt) return reply({ error: "Two-factor is already set up. Enter your code." }, 409);
    const secret = newTotpSecret();
    await db.session.update({ where: { id: pending.sessionId }, data: { totpEnrolSecretEnc: encryptSecret(secret) } });
    const base32 = base32Encode(secret);
    return reply({ ok: true, secret: base32, otpauthUri: otpauthUri(base32, pending.email) });
  }

  if (input.action === "enrolConfirm") {
    if (user.totpEnabledAt) return reply({ error: "Two-factor is already set up." }, 409);
    const session = await db.session.findUnique({ where: { id: pending.sessionId }, select: { totpEnrolSecretEnc: true } });
    if (!session?.totpEnrolSecretEnc) return reply({ error: "Start setup first." }, 409);
    if (!(await reserveAttempt(pending))) return failed(pending, ip, "attempt-limit");
    const counter = verifyTotp(decryptSecret(session.totpEnrolSecretEnc), input.code, Date.now(), null);
    if (counter === null) return failed(pending, ip, "enrol-wrong-code");
    const codes = generateRecoveryCodes();
    const enabled = await db.user.updateMany({
      where: { id: pending.userId, totpEnabledAt: null },
      data: { totpSecretEnc: session.totpEnrolSecretEnc, totpEnabledAt: new Date(), totpLastCounter: counter, recoveryCodeHashes: codes.map(hashRecoveryCode) },
    });
    if (enabled.count !== 1) return reply({ error: "Two-factor was just set up from another sign-in. Sign in again." }, 409);
    await db.auditLog.create({ data: { actorId: pending.userId, action: "OWNER_2FA_ENABLED", entity: "User", entityId: pending.userId, ip } });
    // Always email the owner when 2FA is (re)enabled: detects a hijacked first enrolment.
    await db.notification.create({
      data: { audience: "OWNER", channel: "EMAIL", type: "OWNER_2FA_ENABLED", title: "JEEVA: two-step verification was turned on", body: `An authenticator app was linked to the JEEVA owner account${ip ? ` from IP ${ip}` : ""} at ${new Date().toISOString()}. If this wasn't you, run the server reset command and change your password immediately.`, recipient: pending.email, status: "PENDING" },
    });
    // Recovery codes are shown exactly once and never retrievable again.
    return completeSignIn(pending, request, "totp-enrolment", { recoveryCodes: codes });
  }

  if (!user.totpEnabledAt || !user.totpSecretEnc) return reply({ error: "Set up two-factor first." }, 409);
  if (!(await reserveAttempt(pending))) {
    const fresh = await db.user.findUnique({ where: { id: pending.userId }, select: { secondFactorFailures: true } });
    if ((fresh?.secondFactorFailures ?? 0) >= MAX_ACCOUNT_FAILURES) await lockOut(pending, ip);
    else await db.session.deleteMany({ where: { id: pending.sessionId } });
    return reply({ error: "Too many attempts. Please sign in again later." }, 429);
  }

  if (input.action === "verify") {
    const counter = verifyTotp(decryptSecret(user.totpSecretEnc), input.code, Date.now(), user.totpLastCounter);
    if (counter === null) return failed(pending, ip, "wrong-or-reused-code");
    // Compare-and-set on the counter: the same code can never be used twice.
    const advanced = await db.user.updateMany({
      where: { id: pending.userId, OR: [{ totpLastCounter: null }, { totpLastCounter: { lt: counter } }] },
      data: { totpLastCounter: counter },
    });
    if (advanced.count !== 1) return failed(pending, ip, "code-already-used");
    return completeSignIn(pending, request, "totp", {});
  }

  // Recovery code: single use. Compare-and-set against the exact array read,
  // so two codes used at the same moment can never resurrect each other.
  const hash = hashRecoveryCode(input.code);
  if (!user.recoveryCodeHashes.includes(hash)) return failed(pending, ip, "wrong-recovery-code");
  const remaining = user.recoveryCodeHashes.filter((value) => value !== hash);
  const consumed = await db.user.updateMany({
    where: { id: pending.userId, recoveryCodeHashes: { equals: user.recoveryCodeHashes } },
    data: { recoveryCodeHashes: remaining },
  });
  if (consumed.count !== 1) return reply({ error: "Recovery codes changed at the same moment. Try again." }, 409);
  await db.notification.createMany({
    data: [
      { audience: "OWNER", channel: "IN_APP", type: "OWNER_RECOVERY_CODE_USED", title: "Recovery code used", body: `A recovery code was used to sign in. ${remaining.length} codes left. Regenerate them under Security if you are running low.` },
      { audience: "OWNER", channel: "EMAIL", type: "OWNER_RECOVERY_CODE_USED", title: "JEEVA: a recovery code was used to sign in", body: `A recovery code was used to sign in to the JEEVA owner account${ip ? ` from IP ${ip}` : ""}. ${remaining.length} codes remain. If this wasn't you, change your password and regenerate recovery codes.`, recipient: pending.email, status: "PENDING" },
    ],
  });
  return completeSignIn(pending, request, "recovery-code", { recoveryCodesLeft: remaining.length });
}
