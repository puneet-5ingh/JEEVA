import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret } from "@/lib/seller-kyc";
import { KYC_DOCUMENT_KEYS, KYC_DOCUMENT_LABELS, type KycDocumentKey } from "@/lib/seller-kyc-constants";

export { KYC_DOCUMENT_KEYS, KYC_DOCUMENT_LABELS, type KycDocumentKey };

/**
 * Private KYC document storage. Files never go to the public media CDN.
 * Each file is encrypted (AES-256-GCM, same key as bank details) and kept outside the web root.
 * Location: SELLER_KYC_STORAGE_DIR (set this to a persistent, non-public path on the server).
 */
const MAX_BYTES = 5 * 1024 * 1024;

export function kycStorageRoot(): string {
  return process.env.SELLER_KYC_STORAGE_DIR?.trim() || path.join(process.cwd(), "private-uploads", "seller-kyc");
}

function sniffMime(buffer: Buffer): "application/pdf" | "image/jpeg" | "image/png" | null {
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

export type ValidUpload = { buffer: Buffer; mime: string; name: string; size: number };

/** Checks size and real file type (magic bytes), not just the browser-declared type. */
export async function readUploadedFile(entry: FormDataEntryValue | null, label: string): Promise<{ ok: true; value: ValidUpload } | { ok: false; error: string }> {
  if (!(entry instanceof File) || entry.size === 0) return { ok: false, error: `${label} is required.` };
  if (entry.size > MAX_BYTES) return { ok: false, error: `${label} must be 5 MB or smaller.` };
  const buffer = Buffer.from(await entry.arrayBuffer());
  const mime = sniffMime(buffer);
  if (!mime) return { ok: false, error: `${label} must be a PDF, JPG or PNG file.` };
  return { ok: true, value: { buffer, mime, name: entry.name.slice(0, 120), size: buffer.length } };
}

export async function saveKycFile(buffer: Buffer): Promise<string> {
  const root = kycStorageRoot();
  await mkdir(root, { recursive: true, mode: 0o700 });
  const storedAs = `${randomBytes(24).toString("hex")}.enc`;
  await writeFile(path.join(root, storedAs), encryptSecret(buffer.toString("base64")), { mode: 0o600 });
  return storedAs;
}

export async function loadKycFile(storedAs: string): Promise<Buffer> {
  if (!/^[a-f0-9]{48}\.enc$/.test(storedAs)) throw new Error("Invalid document reference.");
  const payload = await readFile(path.join(kycStorageRoot(), storedAs), "utf8");
  return Buffer.from(decryptSecret(payload), "base64");
}

/** Removes a stored file that is no longer referenced. Missing files are ignored. */
export async function deleteKycFile(storedAs: string): Promise<void> {
  if (!/^[a-f0-9]{48}\.enc$/.test(storedAs)) return;
  await unlink(path.join(kycStorageRoot(), storedAs)).catch(() => undefined);
}
