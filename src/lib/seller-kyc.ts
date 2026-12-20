import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Seller KYC helpers. Bank account numbers are encrypted with AES-256-GCM using
 * SELLER_KYC_ENCRYPTION_KEY (32 bytes: 64 hex characters or base64). Only the
 * last four digits are ever shown in admin screens.
 */

const ALGORITHM = "aes-256-gcm";
const FORMAT_VERSION = "v1";

function getKey(): Buffer {
  const raw = (process.env.SELLER_KYC_ENCRYPTION_KEY ?? "").trim();
  const key = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error("SELLER_KYC_ENCRYPTION_KEY must be 32 bytes (64 hex characters or base64).");
  }
  return key;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [FORMAT_VERSION, iv.toString("base64"), tag.toString("base64"), data.toString("base64")].join(":");
}

export function decryptSecret(payload: string): string {
  const [version, ivPart, tagPart, dataPart] = payload.split(":");
  if (version !== FORMAT_VERSION || !ivPart || !tagPart || !dataPart) {
    throw new Error("Unrecognised encrypted value.");
  }
  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivPart, "base64"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64")), decipher.final()]).toString("utf8");
}

export function lastFour(value: string): string {
  return value.replace(/\s+/g, "").slice(-4);
}

export const KYC_PATTERNS = {
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
  gstin: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  accountNumber: /^[0-9]{6,18}$/,
  pincode: /^[0-9]{6}$/,
  phone: /^[6-9][0-9]{9}$/,
} as const;
