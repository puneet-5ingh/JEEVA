// Server-only owner 2FA reset. Use ONLY when the owner has lost both the
// authenticator phone and every recovery code.
//
//   npm run admin:reset-2fa -- owner@example.com --confirm
//
// Requires shell access to the server and its DATABASE_URL, which is exactly
// the trust boundary we want: nobody can reset 2FA from the website.
// Effect: clears the authenticator + recovery codes, signs out every owner
// session, and writes an audit record. The owner must enrol again at next login.
import { PrismaClient } from "@prisma/client";

const [, , emailArg, confirm] = process.argv;
if (!emailArg || confirm !== "--confirm") {
  console.error("Usage: npm run admin:reset-2fa -- <owner-email> --confirm");
  process.exit(1);
}
const email = emailArg.trim().toLowerCase();
const db = new PrismaClient();

try {
  const user = await db.user.findUnique({ where: { email }, select: { id: true, role: true, totpEnabledAt: true } });
  if (!user || user.role !== "SUPER_ADMIN") {
    console.error("No owner (SUPER_ADMIN) account with that email.");
    process.exit(1);
  }
  await db.$transaction([
    db.user.update({
      where: { id: user.id },
      data: { totpSecretEnc: null, totpEnabledAt: null, totpLastCounter: null, recoveryCodeHashes: [], secondFactorFailures: 0, lockedUntil: null },
    }),
    db.session.deleteMany({ where: { userId: user.id } }),
    db.auditLog.create({ data: { actorId: null, action: "OWNER_2FA_RESET_BY_SERVER", entity: "User", entityId: user.id, after: { via: "scripts/admin-reset-2fa.mjs", host: process.env.HOSTNAME ?? null } } }),
    db.notification.create({ data: { audience: "OWNER", channel: "IN_APP", type: "OWNER_2FA_RESET", title: "Two-factor was reset from the server", body: "Owner two-factor authentication was reset using the server command. If you did not do this, your server may be compromised." } }),
  ]);
  console.log(`2FA reset for ${email}. All owner sessions signed out. Set up the authenticator again at next sign-in.`);
} finally {
  await db.$disconnect();
}
