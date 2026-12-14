import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { decryptSecret, generateRecoveryCodes, hashRecoveryCode, verifyTotp } from "@/lib/totp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ code: z.string().trim().regex(/^\d{6}$/) });

/** Owner regenerates recovery codes. Needs a fresh authenticator code (step-up). */
export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter the 6-digit code from your app." }, { status: 400 });

  const user = await db.user.findUnique({ where: { id: owner.id }, select: { totpSecretEnc: true, totpLastCounter: true } });
  if (!user?.totpSecretEnc) return NextResponse.json({ error: "Two-factor is not set up." }, { status: 409 });
  const ip = request.headers.get("x-real-ip")?.slice(0, 64) ?? null;
  // Step-up guesses share the account-wide 2FA failure budget.
  const reserved = await db.user.updateMany({ where: { id: owner.id, secondFactorFailures: { lt: 5 } }, data: { secondFactorFailures: { increment: 1 } } });
  if (reserved.count !== 1) return NextResponse.json({ error: "Too many wrong codes. Sign out and sign in again." }, { status: 429 });
  const counter = verifyTotp(decryptSecret(user.totpSecretEnc), parsed.data.code, Date.now(), user.totpLastCounter);
  if (counter === null) {
    await db.auditLog.create({ data: { actorId: owner.id, action: "OWNER_2FA_FAILED", entity: "User", entityId: owner.id, ip, after: { reason: "recovery-regenerate-wrong-code" } } });
    return NextResponse.json({ error: "That code is not valid." }, { status: 400 });
  }
  const codes = generateRecoveryCodes();
  const updated = await db.user.updateMany({
    where: { id: owner.id, OR: [{ totpLastCounter: null }, { totpLastCounter: { lt: counter } }] },
    data: { totpLastCounter: counter, recoveryCodeHashes: codes.map(hashRecoveryCode), secondFactorFailures: 0 },
  });
  if (updated.count !== 1) return NextResponse.json({ error: "That code was already used. Wait for the next one." }, { status: 400 });
  await db.auditLog.create({ data: { actorId: owner.id, action: "OWNER_RECOVERY_CODES_REGENERATED", entity: "User", entityId: owner.id, ip } });
  return NextResponse.json({ recoveryCodes: codes }, { headers: { "Cache-Control": "no-store" } });
}
