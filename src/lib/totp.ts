import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getAuthSecret } from "@/lib/env";

/**
 * TOTP (RFC 6238, HMAC-SHA1, 30 s, 6 digits) using only node:crypto, so it is
 * compatible with Google/Microsoft Authenticator, Authy, 1Password, etc.
 * Unit-tested against the RFC 6238 test vectors (tests/totp.test.ts).
 */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/g, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = B32.indexOf(char);
    if (index < 0) throw new Error("INVALID_BASE32");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** HOTP value for a counter (RFC 4226 dynamic truncation). */
export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", secret).update(message).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binary =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);
  return String(binary % 10 ** digits).padStart(digits, "0");
}

export const TOTP_STEP_SECONDS = 30;

export function totpCounter(atMs: number): number {
  return Math.floor(atMs / 1000 / TOTP_STEP_SECONDS);
}

/**
 * Verify a 6-digit code allowing ±1 step of clock drift. Returns the matched
 * counter (so the caller can reject replays), or null.
 */
export function verifyTotp(secret: Buffer, code: string, atMs: number, lastUsedCounter: number | null): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = totpCounter(atMs);
  for (const counter of [now - 1, now, now + 1]) {
    if (lastUsedCounter !== null && counter <= lastUsedCounter) continue; // replay / reuse
    const expected = Buffer.from(hotp(secret, counter));
    const given = Buffer.from(code);
    if (expected.length === given.length && timingSafeEqual(expected, given)) return counter;
  }
  return null;
}

export function newTotpSecret(): Buffer {
  return randomBytes(20); // 160-bit, RFC 4226 recommendation
}

export function otpauthUri(secretBase32: string, account: string, issuer = "JEEVA"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret: secretBase32, issuer, algorithm: "SHA1", digits: "6", period: String(TOTP_STEP_SECONDS) });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// ── Secret encryption at rest (AES-256-GCM, key derived from AUTH_SECRET) ──

function encryptionKey(): Buffer {
  return createHash("sha256").update("jeeva-totp-v1:" + getAuthSecret()).digest();
}

export function encryptSecret(secret: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(secret), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptSecret(payload: string): Buffer {
  const [version, iv, tag, data] = payload.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("INVALID_TOTP_PAYLOAD");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"), { authTagLength: 16 });
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]);
}

// ── Recovery codes (shown once; only SHA-256 hashes stored) ──

export function generateRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const raw = base32Encode(randomBytes(8)).slice(0, 10);
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
}

export function normaliseRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z2-7]/g, "");
}

/** Keyed hash (HMAC with a key derived from AUTH_SECRET): a leaked database alone cannot be brute-forced offline. */
export function hashRecoveryCode(code: string): string {
  const key = createHash("sha256").update("jeeva-recovery-key-v2:" + getAuthSecret()).digest();
  return createHmac("sha256", key).update(normaliseRecoveryCode(code)).digest("hex");
}
