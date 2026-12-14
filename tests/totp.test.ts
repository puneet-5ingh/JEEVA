import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
  hotp,
  otpauthUri,
  totpCounter,
  verifyTotp,
} from "../src/lib/totp";

// RFC 6238 Appendix B: SHA-1 secret is ASCII "12345678901234567890".
const RFC_SECRET = Buffer.from("12345678901234567890", "ascii");
const saved = process.env.AUTH_SECRET;
beforeEach(() => { process.env.AUTH_SECRET = "test-secret-that-is-at-least-32-characters-long"; });
afterEach(() => { process.env.AUTH_SECRET = saved; });

describe("TOTP (RFC 6238 vectors, 8 digits truncated to the RFC table)", () => {
  // RFC values are 8-digit; the last 6 digits equal the 6-digit code.
  const vectors: [number, string][] = [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
  ];
  for (const [seconds, eight] of vectors) {
    it(`matches RFC vector at T=${seconds}`, () => {
      expect(hotp(RFC_SECRET, totpCounter(seconds * 1000), 8)).toBe(eight);
      expect(hotp(RFC_SECRET, totpCounter(seconds * 1000), 6)).toBe(eight.slice(2));
    });
  }
});

describe("verifyTotp", () => {
  const t = 1234567890 * 1000;
  const code = hotp(RFC_SECRET, totpCounter(t));
  it("accepts the current code and ±1 step drift", () => {
    expect(verifyTotp(RFC_SECRET, code, t, null)).toBe(totpCounter(t));
    expect(verifyTotp(RFC_SECRET, code, t + 30000, null)).toBe(totpCounter(t));
    expect(verifyTotp(RFC_SECRET, code, t + 90000, null)).toBeNull();
  });
  it("rejects replay of an already-used step", () => {
    expect(verifyTotp(RFC_SECRET, code, t, totpCounter(t))).toBeNull();
  });
  it("rejects malformed codes", () => {
    expect(verifyTotp(RFC_SECRET, "12345", t, null)).toBeNull();
    expect(verifyTotp(RFC_SECRET, "abcdef", t, null)).toBeNull();
  });
});

describe("helpers", () => {
  it("round-trips base32", () => {
    const buf = Buffer.from("hello jeeva 2fa!");
    expect(base32Decode(base32Encode(buf)).equals(buf)).toBe(true);
    expect(base32Encode(Buffer.from("12345678901234567890"))).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  });
  it("encrypts secrets so the stored value never contains the secret", () => {
    const stored = encryptSecret(RFC_SECRET);
    expect(stored.includes(RFC_SECRET.toString("base64url"))).toBe(false);
    expect(decryptSecret(stored).equals(RFC_SECRET)).toBe(true);
    expect(encryptSecret(RFC_SECRET)).not.toBe(stored);
  });
  it("detects tampering", () => {
    const parts = encryptSecret(RFC_SECRET).split(".");
    parts[3] = (parts[3]![0] === "A" ? "B" : "A") + parts[3]!.slice(1);
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });
  it("generates unique recovery codes and hashes them case-insensitively", () => {
    const codes = generateRecoveryCodes();
    expect(codes.length).toBe(10);
    expect(new Set(codes).size).toBe(10);
    expect(hashRecoveryCode(codes[0]!)).toBe(hashRecoveryCode(codes[0]!.toLowerCase().replace("-", " ")));
  });
  it("builds an otpauth URI", () => {
    expect(otpauthUri("ABC", "owner@jeeva.in").startsWith("otpauth://totp/JEEVA%3Aowner%40jeeva.in?secret=ABC")).toBe(true);
  });
});
