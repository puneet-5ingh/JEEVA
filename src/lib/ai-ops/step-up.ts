import { db } from "@/lib/db";
import { decryptSecret, verifyTotp } from "@/lib/totp";

export type StepUpResult = { ok: true } | { ok: false; status: number; error: string };

/**
 * Fresh authenticator code for a sensitive owner action (same rules as the
 * recovery-code step-up): shares the account-wide failure budget and refuses a
 * code that was already used.
 */
export async function verifyOwnerStepUp(ownerId: string, code: string, ip: string | null, reason: string): Promise<StepUpResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, status: 400, error: "Enter the 6-digit code from your authenticator app." };
  const user = await db.user.findUnique({ where: { id: ownerId }, select: { totpSecretEnc: true, totpLastCounter: true } });
  if (!user?.totpSecretEnc) return { ok: false, status: 409, error: "Two-factor is not set up. Turn on 2FA in the Security centre first." };
  const reserved = await db.user.updateMany({ where: { id: ownerId, secondFactorFailures: { lt: 5 } }, data: { secondFactorFailures: { increment: 1 } } });
  if (reserved.count !== 1) return { ok: false, status: 429, error: "Too many wrong codes. Sign out and sign in again." };
  const counter = verifyTotp(decryptSecret(user.totpSecretEnc), code, Date.now(), user.totpLastCounter);
  if (counter === null) {
    await db.auditLog.create({ data: { actorId: ownerId, action: "OWNER_2FA_FAILED", entity: "User", entityId: ownerId, ip, after: { reason } } });
    return { ok: false, status: 400, error: "That code is not valid." };
  }
  const updated = await db.user.updateMany({
    where: { id: ownerId, OR: [{ totpLastCounter: null }, { totpLastCounter: { lt: counter } }] },
    data: { totpLastCounter: counter, secondFactorFailures: 0 },
  });
  if (updated.count !== 1) return { ok: false, status: 400, error: "That code was already used. Wait for the next one." };
  return { ok: true };
}
